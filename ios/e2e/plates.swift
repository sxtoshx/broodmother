import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let arguments = CommandLine.arguments
let folder = URL(fileURLWithPath: arguments.count > 1 ? arguments[1] : "plates")
let count = arguments.count > 2 ? Int(arguments[2]) ?? 8 : 8
let sizes = [(900, 900), (1200, 800), (800, 1200)]

struct Seeded: RandomNumberGenerator {
    var state: UInt64
    mutating func next() -> UInt64 {
        state = state &* 6364136223846793005 &+ 1442695040888963407
        return state
    }
}

func color(_ r: Double, _ g: Double, _ b: Double) -> CGColor { CGColor(srgbRed: r, green: g, blue: b, alpha: 1) }

let foods = [color(0.85, 0.35, 0.2), color(0.95, 0.8, 0.35), color(0.4, 0.65, 0.3), color(0.6, 0.35, 0.2), color(0.95, 0.95, 0.85), color(0.75, 0.15, 0.2)]
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
for index in 0..<count {
    var random = Seeded(state: UInt64(index + 1) * 7919)
    let (width, height) = sizes[index % sizes.count]
    let dx = Double(width - 900) / 2, dy = Double(height - 900) / 2
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.setFillColor(color(0.35 + Double(index % 3) * 0.08, 0.22, 0.14))
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.translateBy(x: dx, y: dy)
    context.setFillColor(color(0.97, 0.97, 0.95))
    context.fillEllipse(in: CGRect(x: 90, y: 90, width: 720, height: 720))
    context.setFillColor(color(0.9, 0.9, 0.88))
    context.fillEllipse(in: CGRect(x: 170, y: 170, width: 560, height: 560))
    for _ in 0..<(5 + index % 4) {
        context.setFillColor(foods[Int.random(in: 0..<foods.count, using: &random)])
        let size = Double.random(in: 90...220, using: &random)
        let x = Double.random(in: 230...(670 - size), using: &random), y = Double.random(in: 230...(670 - size), using: &random)
        context.fillEllipse(in: CGRect(x: x, y: y, width: size, height: size * Double.random(in: 0.6...1, using: &random)))
    }
    let url = folder.appendingPathComponent(String(format: "plate-%02d.jpg", index))
    let destination = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, context.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
    CGImageDestinationFinalize(destination)
}
print("\(count) plates in \(folder.path)")
