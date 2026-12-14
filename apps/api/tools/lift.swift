import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers
// Usage: lift <in> <out.png>  — cuts out the main subject(s) with Apple's on-device Vision model.
let a = CommandLine.arguments
guard a.count == 3, let src = CIImage(contentsOf: URL(fileURLWithPath: a[1]), options: [.applyOrientationProperty: true]) else { FileHandle.standardError.write("usage: lift in out.png\n".data(using: .utf8)!); exit(2) }
let req = VNGenerateForegroundInstanceMaskRequest()
let h = VNImageRequestHandler(ciImage: src)
do {
  try h.perform([req])
  guard let r = req.results?.first, !r.allInstances.isEmpty else { print("{\"ok\":false}"); exit(3) }
  let buf = try r.generateMaskedImage(ofInstances: r.allInstances, from: h, croppedToInstancesExtent: true)
  let img = CIImage(cvPixelBuffer: buf)
  let ctx = CIContext()
  guard let cg = ctx.createCGImage(img, from: img.extent), let dst = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[2]) as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(4) }
  CGImageDestinationAddImage(dst, cg, nil); CGImageDestinationFinalize(dst)
  print("{\"ok\":true,\"instances\":\(r.allInstances.count),\"w\":\(cg.width),\"h\":\(cg.height)}")
} catch { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(5) }
