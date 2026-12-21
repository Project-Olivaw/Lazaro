// The figures of this project. One module per figure in figs/; see olivaw-makerkit/docs/figures.md.
export default {
  out: "out",
  // PNG stills land here too, for the assembly manual (\includegraphics{img/<still>}).
  manual: "../manual/img",
  // Clips land here when the project has a video; sync-footage.sh also copies them from out/video.
  video: "../../video/public/figures",
  figures: ["figs/getup.mjs", "figs/policy.mjs", "figs/wiring.mjs"],
};
