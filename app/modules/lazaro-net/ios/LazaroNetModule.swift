import ExpoModulesCore
import Network
import NetworkExtension
import dnssd

/// Discovery of Lázaro robots and joining a robot's access point, for `src/features/discovery`
/// and `src/features/connection/controller.ts`.
///
/// - Browsing uses `NWBrowser` (Bonjour with TXT) for `_lazaro._tcp`. iOS gates it behind the
///   Local Network permission and has no API reporting that permission's state; the one signal
///   is the browser failing/waiting with `kDNSServiceErr_PolicyDenied`, surfaced as a
///   `browseError` with code `POLICY_DENIED`.
/// - `NWBrowser` hands back a service *endpoint*, not an address. A short-lived `NWConnection`
///   to that endpoint resolves it; its `remoteEndpoint` is the robot's IPv4.
/// - Joining uses `NEHotspotConfiguration(ssidPrefix:)` — the AP is `Lazaro-xxxx` with a
///   per-robot suffix — and `joinOnce = true`, so the phone does not keep preferring an AP with
///   no internet. Needs the Hotspot Configuration entitlement (paid team; see
///   `plugins/withHotspotEntitlement.js`).
public class LazaroNetModule: Module {
  private let queue = DispatchQueue(label: "co.grisu.lazaronet")
  private var browsers: [NWBrowser] = []
  private var resolving: [String: NWConnection] = [:]

  public func definition() -> ModuleDefinition {
    Name("LazaroNet")

    Events("serviceFound", "serviceLost", "networkJoined", "networkLost", "browseError")

    Function("isAvailable") { () -> Bool in
      true
    }

    Function("startBrowse") { (types: [String]) in
      self.queue.async { self.startBrowsing(types) }
    }

    Function("stopBrowse") {
      self.queue.async { self.stopBrowsing() }
    }

    AsyncFunction("joinNetwork") { (ssidPrefix: String, passphrase: String, promise: Promise) in
      if ssidPrefix.isEmpty {
        promise.reject("INVALID", "SSID prefix is empty")
        return
      }
      let config = passphrase.isEmpty
        ? NEHotspotConfiguration(ssidPrefix: ssidPrefix)
        : NEHotspotConfiguration(ssidPrefix: ssidPrefix, passphrase: passphrase, isWEP: false)
      config.joinOnce = true
      NEHotspotConfigurationManager.shared.apply(config) { error in
        if let error = error as NSError?, error.domain == NEHotspotConfigurationErrorDomain {
          switch NEHotspotConfigurationError(rawValue: error.code) {
          case .alreadyAssociated:
            break
          case .userDenied:
            promise.reject("USER_DENIED", error.localizedDescription)
            return
          case .invalid, .invalidSSID, .invalidWPAPassphrase, .invalidWEPPassphrase,
               .invalidEAPSettings, .invalidHS20Settings, .invalidHS20DomainName, .invalidSSIDPrefix:
            promise.reject("INVALID", error.localizedDescription)
            return
          default:
            promise.reject("UNAVAILABLE", error.localizedDescription)
            return
          }
        } else if let error {
          promise.reject("UNAVAILABLE", error.localizedDescription)
          return
        }
        self.sendEvent("networkJoined", ["ssid": ssidPrefix])
        promise.resolve(ssidPrefix)
      }
    }

    AsyncFunction("leaveNetwork") { (ssidPrefix: String, promise: Promise) in
      NEHotspotConfigurationManager.shared.getConfiguredSSIDs { ssids in
        for ssid in ssids where ssid.hasPrefix(ssidPrefix) {
          NEHotspotConfigurationManager.shared.removeConfiguration(forSSID: ssid)
        }
        self.sendEvent("networkLost", ["ssid": ssidPrefix])
        promise.resolve()
      }
    }

    OnDestroy {
      self.queue.sync { self.stopBrowsing() }
    }
  }

  // MARK: - Browse (always on `queue`)

  private func startBrowsing(_ types: [String]) {
    stopBrowsing()
    for type in types {
      let params = NWParameters.tcp
      params.includePeerToPeer = false
      let browser = NWBrowser(for: .bonjourWithTXTRecord(type: type, domain: "local."), using: params)
      browser.stateUpdateHandler = { [weak self] state in
        switch state {
        case .failed(let error), .waiting(let error):
          self?.reportBrowseError(error)
        default:
          break
        }
      }
      browser.browseResultsChangedHandler = { [weak self] _, changes in
        guard let self else { return }
        for change in changes {
          switch change {
          case .added(let result):
            self.resolve(result, type: type)
          case .removed(let result):
            if case let .service(name, _, _, _) = result.endpoint {
              self.resolving.removeValue(forKey: "\(type)/\(name)")?.cancel()
              self.sendEvent("serviceLost", ["name": name, "type": type])
            }
          case .changed(_, let new, _):
            self.resolve(new, type: type)
          default:
            break
          }
        }
      }
      browser.start(queue: queue)
      browsers.append(browser)
    }
  }

  private func stopBrowsing() {
    browsers.forEach { $0.cancel() }
    browsers.removeAll()
    resolving.values.forEach { $0.cancel() }
    resolving.removeAll()
  }

  private func reportBrowseError(_ error: NWError) {
    var code = "BROWSE_FAILED"
    if case let .dns(dnsError) = error, dnsError == DNSServiceErrorType(kDNSServiceErr_PolicyDenied) {
      code = "POLICY_DENIED"
    }
    sendEvent("browseError", ["code": code, "message": error.localizedDescription])
  }

  /// Opens a throwaway TCP connection to the service so Network.framework resolves it.
  private func resolve(_ result: NWBrowser.Result, type: String) {
    guard case let .service(name, _, _, _) = result.endpoint else { return }
    var txt: [String: String] = [:]
    if case let .bonjour(record) = result.metadata {
      for (key, value) in record.dictionary { txt[key] = value }
    }
    let key = "\(type)/\(name)"
    resolving.removeValue(forKey: key)?.cancel()

    // IPv4 only: the ESP32 answers A records, and a link-local IPv6 literal is useless to a WebSocket URL.
    let params = NWParameters.tcp
    if let ip = params.defaultProtocolStack.internetProtocol as? NWProtocolIP.Options {
      ip.version = .v4
    }
    let connection = NWConnection(to: result.endpoint, using: params)
    resolving[key] = connection
    var done = false
    let finish: (String?, [String], Int) -> Void = { [weak self] host, addresses, port in
      guard let self, !done else { return }
      done = true
      connection.stateUpdateHandler = nil
      connection.cancel()
      // Superseded by a newer resolve, or the service was lost meanwhile: stay quiet.
      guard self.resolving[key] === connection else { return }
      self.resolving.removeValue(forKey: key)
      self.sendEvent("serviceFound", [
        "name": name, "type": type, "host": host as Any, "addresses": addresses, "port": port, "txt": txt,
      ])
    }

    connection.stateUpdateHandler = { state in
      switch state {
      case .ready:
        if case let .hostPort(host, port) = connection.currentPath?.remoteEndpoint {
          let address = Self.describe(host)
          finish(address.name, address.ip.map { [$0] } ?? [], Int(port.rawValue))
        } else {
          finish(nil, [], 80)
        }
      case .failed, .cancelled:
        finish(nil, [], 80)
      default:
        break
      }
    }
    connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + 4) { finish(nil, [], 80) }
  }

  /// IPv6 literals come back as `fe80::1%en0`; the scope suffix is useless in a URL.
  private static func describe(_ host: Network.NWEndpoint.Host) -> (name: String?, ip: String?) {
    switch host {
    case .ipv4(let v4):
      return (nil, "\(v4)")
    case .ipv6(let v6):
      let raw = "\(v6)"
      return (nil, raw.split(separator: "%").first.map(String.init) ?? raw)
    case .name(let name, _):
      return (name, nil)
    @unknown default:
      return (nil, nil)
    }
  }
}
