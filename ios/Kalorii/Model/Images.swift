import SwiftUI
import UIKit

nonisolated enum Photo {
    static let side: CGFloat = 1024
    static let quality: CGFloat = 0.82
    static let unreadable = "Не получилось открыть фото. Попробуй другое."

    @concurrent
    static func shrink(_ data: Data) async throws -> Data {
        guard let image = UIImage(data: data) else { throw APIError(status: 0, message: unreadable) }
        return try shrink(image)
    }

    static func shrink(_ image: UIImage) throws -> Data {
        let size = image.size
        guard size.width > 0, size.height > 0 else { throw APIError(status: 0, message: unreadable) }
        let k = min(1, side / max(size.width, size.height))
        let target = CGSize(width: max(1, (size.width * k).rounded()), height: max(1, (size.height * k).rounded()))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let drawn = UIGraphicsImageRenderer(size: target, format: format).image { _ in image.draw(in: CGRect(origin: .zero, size: target)) }
        guard let jpeg = drawn.jpegData(compressionQuality: quality) else { throw APIError(status: 0, message: unreadable) }
        return jpeg
    }

    static func dataURL(_ jpeg: Data) -> String { "data:image/jpeg;base64,\(jpeg.base64EncodedString())" }

    @concurrent
    static func decode(_ data: Data, fitting pixels: CGFloat) async -> UIImage? {
        guard let image = UIImage(data: data) else { return nil }
        let longest = max(image.size.width, image.size.height) * image.scale
        guard longest > pixels else { return image.preparingForDisplay() ?? image }
        let k = pixels / longest
        return await image.byPreparingThumbnail(ofSize: CGSize(width: image.size.width * image.scale * k, height: image.size.height * image.scale * k)) ?? image
    }
}

final class ImageStore {
    static let shared = ImageStore()

    private let memory = NSCache<NSString, UIImage>()
    private let session: URLSession = {
        let configuration = URLSessionConfiguration.default
        configuration.urlCache = URLCache(memoryCapacity: 16 << 20, diskCapacity: 300 << 20)
        configuration.requestCachePolicy = .returnCacheDataElseLoad
        return URLSession(configuration: configuration)
    }()
    private var inflight: [String: Task<UIImage?, Never>] = [:]

    init() {
        memory.totalCostLimit = 120 << 20
    }

    static func key(_ url: URL, pixels: CGFloat) -> String { "\(url.path)@\(Int(pixels))" }

    func cached(_ url: URL, pixels: CGFloat) -> UIImage? { memory.object(forKey: Self.key(url, pixels: pixels) as NSString) }

    func remember(_ image: UIImage, for url: URL, pixels: CGFloat) {
        memory.setObject(image, forKey: Self.key(url, pixels: pixels) as NSString, cost: Int(image.size.width * image.size.height * image.scale * image.scale * 4))
    }

    func load(_ url: URL, pixels: CGFloat) async -> UIImage? {
        let key = Self.key(url, pixels: pixels)
        if let image = memory.object(forKey: key as NSString) { return image }
        if let running = inflight[key] { return await running.value }
        let session = session
        let task = Task<UIImage?, Never> {
            var request = URLRequest(url: url)
            request.cachePolicy = .returnCacheDataElseLoad
            guard let (data, response) = try? await session.data(for: request),
                  (response as? HTTPURLResponse)?.statusCode == 200 else { return nil }
            return await Photo.decode(data, fitting: pixels)
        }
        inflight[key] = task
        let image = await task.value
        inflight[key] = nil
        if let image { remember(image, for: url, pixels: pixels) }
        return image
    }
}

struct RemoteImage: View {
    let url: URL?
    var pixels: CGFloat = 480
    var placeholder: Color = Color("Raised")
    var mode: ContentMode = .fill

    @State private var image: UIImage?

    var body: some View {
        placeholder
            .overlay {
                if let shown = image ?? url.flatMap({ ImageStore.shared.cached($0, pixels: pixels) }) {
                    Image(uiImage: shown)
                        .resizable()
                        .aspectRatio(contentMode: mode)
                        .transition(.opacity)
                }
            }
            .clipped()
        .task(id: url) {
            guard let url else { return }
            if let ready = ImageStore.shared.cached(url, pixels: pixels) {
                image = ready
                return
            }
            let loaded = await ImageStore.shared.load(url, pixels: pixels)
            withAnimation(.easeOut(duration: 0.2)) { image = loaded }
        }
    }
}
