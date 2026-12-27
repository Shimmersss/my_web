// Offline, deterministic generation of the site's two silent short films.
// No renderer or transcode is run by the web server.
import Foundation
import Metal

enum RenderError: Error { case arguments, noGPU, unavailable, failed }
let args = CommandLine.arguments
guard (args.count == 3 || args.count == 4), let film = ["tide", "orbit"].firstIndex(of: args[2]) else {
    throw RenderError.arguments
}
let frameCount = [18,24][film] * 24
let selected = args.count == 4 ? Int(args[3]) : nil
guard args.count == 3 || (selected.map { (0..<frameCount).contains($0) } ?? false) else { throw RenderError.arguments }
guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else { throw RenderError.noGPU }
let library = try device.makeLibrary(source: String(contentsOfFile: args[1], encoding: .utf8), options: nil)
guard let kernel = library.makeFunction(name: "expose") else { throw RenderError.unavailable }
let pipeline = try device.makeComputePipelineState(function: kernel)
let frames = selected.map { [$0] } ?? Array(0..<frameCount)
let w = 1280, h = 720, bytes = w * h * 4
guard let pixels = device.makeBuffer(length: bytes, options: .storageModeShared) else { throw RenderError.unavailable }
for frame in frames {
    try autoreleasepool {
        guard let buffer = queue.makeCommandBuffer(), let encoder = buffer.makeComputeCommandEncoder() else { throw RenderError.unavailable }
        encoder.setComputePipelineState(pipeline)
        encoder.setBuffer(pixels, offset: 0, index: 0)
        var parameters = SIMD4<Float>(Float(film), Float(frame) / 24, Float(w), Float(h))
        encoder.setBytes(&parameters, length: MemoryLayout.size(ofValue: parameters), index: 1)
        encoder.dispatchThreads(MTLSize(width: w, height: h, depth: 1), threadsPerThreadgroup: MTLSize(width: 16, height: 16, depth: 1))
        encoder.endEncoding()
        buffer.commit()
        buffer.waitUntilCompleted()
        guard buffer.status == .completed else { throw RenderError.failed }
        try FileHandle.standardOutput.write(contentsOf: Data(bytesNoCopy: pixels.contents(), count: bytes, deallocator: .none))
    }
}
