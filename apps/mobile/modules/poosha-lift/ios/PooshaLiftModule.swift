import CoreImage
import ExpoModulesCore
import ImageIO
import UniformTypeIdentifiers
import Vision

// Apple's subject lift (the model behind "Lift subject from background" in Photos), run on the phone: nothing is sent.
// lift(uri) writes a PNG the size of the input with a transparent background and returns its file URI, or nil when
// Vision finds no subject. Instances whose centre lies outside the middle of the photo are left out, so a crop of one
// piece from a multi-garment photo drops most of a neighbour that only reaches into its edge.
public class PooshaLiftModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PooshaLift")

    AsyncFunction("lift") { (uri: String) -> [String: Any]? in
      guard let url = URL(string: uri),
        let src = CIImage(contentsOf: url, options: [.applyOrientationProperty: true])
      else { return nil }
      let req = VNGenerateForegroundInstanceMaskRequest()
      let handler = VNImageRequestHandler(ciImage: src)
      try handler.perform([req])
      guard let r = req.results?.first, !r.allInstances.isEmpty else { return nil }

      // Keep instances centred in the middle 70% of the photo; all of them if none is.
      var keep = IndexSet()
      let labels = r.instanceMask
      CVPixelBufferLockBaseAddress(labels, .readOnly)
      let w = CVPixelBufferGetWidth(labels), h = CVPixelBufferGetHeight(labels)
      let row = CVPixelBufferGetBytesPerRow(labels)
      if let base = CVPixelBufferGetBaseAddress(labels)?.assumingMemoryBound(to: UInt8.self) {
        var sx = [Int: Double](), sy = [Int: Double](), n = [Int: Double]()
        let step = max(1, min(w, h) / 160)
        for y in stride(from: 0, to: h, by: step) {
          for x in stride(from: 0, to: w, by: step) {
            let id = Int(base[y * row + x])
            if id == 0 { continue }
            sx[id, default: 0] += Double(x); sy[id, default: 0] += Double(y); n[id, default: 0] += 1
          }
        }
        for id in r.allInstances {
          guard let c = n[id], c > 0 else { continue }
          let cx = sx[id]! / c / Double(w), cy = sy[id]! / c / Double(h)
          if cx > 0.15 && cx < 0.85 && cy > 0.15 && cy < 0.85 { keep.insert(id) }
        }
      }
      CVPixelBufferUnlockBaseAddress(labels, .readOnly)
      if keep.isEmpty { keep = r.allInstances }

      let buf = try r.generateMaskedImage(ofInstances: keep, from: handler, croppedToInstancesExtent: false)
      let img = CIImage(cvPixelBuffer: buf)
      guard let cg = CIContext().createCGImage(img, from: img.extent) else { return nil }
      let out = FileManager.default.temporaryDirectory.appendingPathComponent("lift-\(UUID().uuidString).png")
      guard let dst = CGImageDestinationCreateWithURL(out as CFURL, UTType.png.identifier as CFString, 1, nil) else { return nil }
      CGImageDestinationAddImage(dst, cg, nil)
      guard CGImageDestinationFinalize(dst) else { return nil }
      return ["uri": out.absoluteString, "instances": r.allInstances.count, "kept": keep.count, "width": cg.width, "height": cg.height]
    }
  }
}
