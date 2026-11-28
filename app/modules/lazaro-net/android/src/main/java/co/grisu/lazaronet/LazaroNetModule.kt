package co.grisu.lazaronet

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiInfo
import android.net.wifi.WifiManager
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.PatternMatcher
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.Executors

/**
 * Discovery of Lázaro robots and joining a robot's access point.
 *
 * - Browsing uses `NsdManager` for `_lazaro._tcp`. Many phones drop multicast unless a
 *   `MulticastLock` is held, so one is held for exactly as long as a browse runs.
 * - `resolveService` allows one resolve at a time before API 34 (`FAILURE_ALREADY_ACTIVE`),
 *   so resolves go through a queue there; API 34+ uses `registerServiceInfoCallback`.
 * - Joining uses `WifiNetworkSpecifier` with an SSID **prefix** pattern (`Lazaro-`): the AP name
 *   carries a per-robot suffix, and the system sheet lists every robot in range. Then
 *   **`bindProcessToNetwork`**: the robot's AP has no internet, so without the bind Android keeps
 *   the default route on cellular and every socket to 192.168.4.1 goes nowhere. The bind is undone
 *   when the network is lost or the app leaves it.
 */
class LazaroNetModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is gone" }

  private val nsd: NsdManager by lazy { context.getSystemService(Context.NSD_SERVICE) as NsdManager }
  private val connectivity: ConnectivityManager by lazy {
    context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  }
  private val executor = Executors.newSingleThreadExecutor()

  private val discoveryListeners = mutableListOf<NsdManager.DiscoveryListener>()
  private val infoCallbacks = mutableListOf<NsdManager.ServiceInfoCallback>()
  private var multicastLock: WifiManager.MulticastLock? = null

  // Pre-34 resolve queue: NsdManager only resolves one service at a time.
  private val resolveQueue = ArrayDeque<NsdServiceInfo>()
  private var resolveBusy = false

  private var networkCallback: ConnectivityManager.NetworkCallback? = null

  override fun definition() = ModuleDefinition {
    Name("LazaroNet")

    Events("serviceFound", "serviceLost", "networkJoined", "networkLost", "browseError")

    Function("isAvailable") { appContext.reactContext != null }

    Function("startBrowse") { types: List<String> -> startBrowse(types) }

    Function("stopBrowse") { stopBrowse() }

    AsyncFunction("joinNetwork") { ssidPrefix: String, passphrase: String, promise: Promise ->
      joinNetwork(ssidPrefix, passphrase, promise)
    }

    AsyncFunction("leaveNetwork") { ssidPrefix: String, promise: Promise ->
      releaseNetwork()
      sendEvent("networkLost", mapOf("ssid" to ssidPrefix))
      promise.resolve()
    }

    OnDestroy {
      stopBrowse()
      releaseNetwork()
      executor.shutdown()
    }
  }

  // ---------------------------------------------------------------------------------------
  // Browse
  // ---------------------------------------------------------------------------------------

  @Synchronized
  private fun startBrowse(types: List<String>) {
    stopBrowse()
    try {
      val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
      multicastLock = wifi.createMulticastLock("lazaro-net").apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (e: SecurityException) {
      sendBrowseError("PERMISSION", e.message ?: "Multicast permission missing")
    }
    for (type in types) {
      val listener = object : NsdManager.DiscoveryListener {
        override fun onDiscoveryStarted(serviceType: String) {}
        override fun onDiscoveryStopped(serviceType: String) {}
        override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
          sendBrowseError("BROWSE_FAILED", "Discovery of $serviceType failed ($errorCode)")
        }
        override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
        override fun onServiceFound(info: NsdServiceInfo) = resolve(info)
        override fun onServiceLost(info: NsdServiceInfo) {
          sendEvent("serviceLost", mapOf("name" to info.serviceName, "type" to cleanType(info.serviceType, type)))
        }
      }
      try {
        nsd.discoverServices("$type.", NsdManager.PROTOCOL_DNS_SD, listener)
        discoveryListeners.add(listener)
      } catch (e: SecurityException) {
        sendBrowseError("PERMISSION", e.message ?: "Nearby Wi-Fi devices permission missing")
      } catch (e: IllegalArgumentException) {
        sendBrowseError("BROWSE_FAILED", e.message ?: "Discovery could not start")
      }
    }
  }

  @Synchronized
  private fun stopBrowse() {
    for (listener in discoveryListeners) {
      runCatching { nsd.stopServiceDiscovery(listener) }
    }
    discoveryListeners.clear()
    if (Build.VERSION.SDK_INT >= 34) {
      for (cb in infoCallbacks) runCatching { nsd.unregisterServiceInfoCallback(cb) }
    }
    infoCallbacks.clear()
    resolveQueue.clear()
    resolveBusy = false
    multicastLock?.let { if (it.isHeld) it.release() }
    multicastLock = null
  }

  private fun resolve(info: NsdServiceInfo) {
    if (Build.VERSION.SDK_INT >= 34) resolveModern(info) else enqueueLegacyResolve(info)
  }

  private fun resolveModern(info: NsdServiceInfo) {
    if (Build.VERSION.SDK_INT < 34) return
    val callback = object : NsdManager.ServiceInfoCallback {
      private var done = false
      override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) {
        emitFound(info, emptyList())
      }
      override fun onServiceUpdated(resolved: NsdServiceInfo) {
        if (done) return
        done = true
        emitFound(resolved, resolved.hostAddresses)
        unregister(this)
      }
      override fun onServiceLost() {}
      override fun onServiceInfoCallbackUnregistered() {}
    }
    try {
      nsd.registerServiceInfoCallback(info, executor, callback)
      synchronized(this) { infoCallbacks.add(callback) }
    } catch (e: IllegalArgumentException) {
      emitFound(info, emptyList())
    }
  }

  private fun unregister(callback: NsdManager.ServiceInfoCallback) {
    if (Build.VERSION.SDK_INT < 34) return
    synchronized(this) { infoCallbacks.remove(callback) }
    runCatching { nsd.unregisterServiceInfoCallback(callback) }
  }

  @Synchronized
  private fun enqueueLegacyResolve(info: NsdServiceInfo) {
    resolveQueue.addLast(info)
    drainLegacyResolve()
  }

  @Synchronized
  private fun drainLegacyResolve() {
    if (resolveBusy) return
    val next = resolveQueue.removeFirstOrNull() ?: return
    resolveBusy = true
    @Suppress("DEPRECATION")
    nsd.resolveService(next, object : NsdManager.ResolveListener {
      override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
        emitFound(info, emptyList())
        legacyResolveDone()
      }
      override fun onServiceResolved(resolved: NsdServiceInfo) {
        @Suppress("DEPRECATION")
        emitFound(resolved, listOfNotNull(resolved.host))
        legacyResolveDone()
      }
    })
  }

  @Synchronized
  private fun legacyResolveDone() {
    resolveBusy = false
    drainLegacyResolve()
  }

  private fun emitFound(info: NsdServiceInfo, hosts: List<InetAddress>) {
    val addresses = hosts
      .sortedBy { if (it is Inet4Address) 0 else 1 }
      .mapNotNull { it.hostAddress?.substringBefore('%') }
      .distinct()
    val txt = mutableMapOf<String, String>()
    for ((key, value) in info.attributes) {
      txt[key] = value?.toString(Charsets.UTF_8) ?: ""
    }
    // NsdServiceInfo exposes no host name publicly; the IPs are what the WebSocket URL needs anyway.
    val host: String? = null
    val port = if (info.port > 0) info.port else 80
    sendEvent(
      "serviceFound",
      mapOf(
        "name" to info.serviceName,
        "type" to cleanType(info.serviceType, null),
        "host" to host,
        "addresses" to addresses,
        "port" to port,
        "txt" to txt,
      ),
    )
  }

  /** NSD reports `._lazaro._tcp` / `_lazaro._tcp.`; the JS side wants `_lazaro._tcp`. */
  private fun cleanType(raw: String?, fallback: String?): String {
    val trimmed = raw?.trim('.')
    return if (trimmed.isNullOrEmpty()) fallback ?: "" else trimmed
  }

  private fun sendBrowseError(code: String, message: String) {
    sendEvent("browseError", mapOf("code" to code, "message" to message))
  }

  // ---------------------------------------------------------------------------------------
  // Join the robot's AP (by SSID prefix)
  // ---------------------------------------------------------------------------------------

  private fun joinNetwork(ssidPrefix: String, passphrase: String, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      promise.reject("UNSUPPORTED", "Joining a network from the app needs Android 10 or newer", null)
      return
    }
    if (ssidPrefix.isEmpty()) {
      promise.reject("INVALID", "SSID prefix is empty", null)
      return
    }
    releaseNetwork()

    val specifier = WifiNetworkSpecifier.Builder()
      .setSsidPattern(PatternMatcher(ssidPrefix, PatternMatcher.PATTERN_PREFIX))
      .apply { if (passphrase.isNotEmpty()) setWpa2Passphrase(passphrase) }
      .build()
    val request = NetworkRequest.Builder()
      .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
      .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .setNetworkSpecifier(specifier)
      .build()

    var settled = false
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) {
        connectivity.bindProcessToNetwork(network)
        val ssid = joinedSsid(network) ?: ssidPrefix
        sendEvent("networkJoined", mapOf("ssid" to ssid))
        if (!settled) {
          settled = true
          promise.resolve(ssid)
        }
      }

      override fun onUnavailable() {
        if (!settled) {
          settled = true
          promise.reject("UNAVAILABLE", "The phone could not join a $ssidPrefix… network", null)
        }
        synchronized(this@LazaroNetModule) { if (networkCallback === this) networkCallback = null }
      }

      override fun onLost(network: Network) {
        connectivity.bindProcessToNetwork(null)
        sendEvent("networkLost", mapOf("ssid" to ssidPrefix))
      }
    }

    try {
      connectivity.requestNetwork(request, callback, JOIN_TIMEOUT_MS)
      synchronized(this) { networkCallback = callback }
    } catch (e: SecurityException) {
      promise.reject("USER_DENIED", e.message ?: "Permission to change Wi-Fi is missing", e)
    } catch (e: RuntimeException) {
      promise.reject("INTERNAL", e.message ?: "requestNetwork failed", e)
    }
  }

  /** The joined SSID when Android shares it (API 31+, not redacted), else null. */
  private fun joinedSsid(network: Network): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
    val info = connectivity.getNetworkCapabilities(network)?.transportInfo as? WifiInfo ?: return null
    val ssid = info.ssid?.trim('"') ?: return null
    // Redacted as "<unknown ssid>" without location access.
    return if (ssid.isEmpty() || ssid.startsWith("<")) null else ssid
  }

  @Synchronized
  private fun releaseNetwork() {
    val callback = networkCallback ?: run {
      runCatching { connectivity.bindProcessToNetwork(null) }
      return
    }
    networkCallback = null
    runCatching { connectivity.bindProcessToNetwork(null) }
    runCatching { connectivity.unregisterNetworkCallback(callback) }
  }

  private companion object {
    const val JOIN_TIMEOUT_MS = 30_000
  }
}
