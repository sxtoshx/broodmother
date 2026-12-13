import SwiftUI
import PhotosUI

struct ZoomSpace: EnvironmentKey {
    static let defaultValue: Namespace.ID? = nil
}

extension EnvironmentValues {
    var zoom: Namespace.ID? {
        get { self[ZoomSpace.self] }
        set { self[ZoomSpace.self] = newValue }
    }
}

extension View {
    @ViewBuilder
    func zoomSource(_ id: Int, _ space: Namespace.ID?) -> some View {
        if let space { matchedTransitionSource(id: id, in: space) } else { self }
    }

    @ViewBuilder
    func zoomTarget(_ id: Int, _ space: Namespace.ID?) -> some View {
        if let space { navigationTransition(.zoom(sourceID: id, in: space)) } else { self }
    }
}

struct HomeView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @Namespace private var zoom
    @State private var picking = false
    @State private var pickingSeveral = false
    @State private var shooting = false
    @State private var item: PhotosPickerItem?
    @State private var items: [PhotosPickerItem] = []

    private struct Section: Identifiable {
        let start: Millis
        let ids: [Int]
        var id: Millis { start }
    }

    private var sections: [Section] {
        var result: [Section] = []
        let calendar = Format.calendar
        for id in model.feed {
            guard let post = model.posts[id] else { continue }
            let start = Millis(calendar.startOfDay(for: Format.date(post.at)).timeIntervalSince1970 * 1000)
            if result.last?.start == start {
                result[result.count - 1] = Section(start: start, ids: result[result.count - 1].ids + [id])
            } else {
                result.append(Section(start: start, ids: [id]))
            }
        }
        return result
    }

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $model.path) {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 20) {
                        Color.clear.frame(height: 0).id("top")
                        StoriesRow(add: add)
                        PinsRow()
                        if let mayor = model.mayor { MayorCard(mayor: mayor) }
                        if !model.loaded {
                            Grid3 { ForEach(0..<9, id: \.self) { _ in Ghost().aspectRatio(1, contentMode: .fit) } }
                                .padding(.horizontal, 4)
                        } else if model.feed.isEmpty && model.pending == nil {
                            empty
                        }
                        if let pending = model.pending { PendingTile(pending: pending) }
                        ForEach(sections) { section in
                            DaySection(start: section.start, ids: section.ids)
                        }
                        if model.more {
                            ProgressView()
                                .frame(maxWidth: .infinity)
                                .padding()
                                .task { await model.loadMore() }
                        }
                    }
                    .padding(.bottom, 140)
                }
                .scrollIndicators(.hidden)
                .refreshable { await model.refresh() }
                .onScrollGeometryChange(for: Bool.self) { geometry in
                    geometry.contentOffset.y + geometry.contentInsets.top < AppModel.topSlack
                } action: { _, top in
                    model.atTop = top
                    if top && !model.incoming.isEmpty { model.showIncoming() }
                }
                .onChange(of: model.scrollToTop) {
                    withAnimation(.spring(duration: 0.45)) { proxy.scrollTo("top", anchor: .top) }
                }
            }
            .background(Color.canvas)
            .overlay(alignment: .top) { incomingPill }
            .overlay(alignment: .bottom) { CameraButton(add: add) }
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { toolbar }
            .navigationDestination(for: Route.self) { route in
                destination(route)
            }
            .fullScreenCover(isPresented: Binding(get: { model.story != nil }, set: { if !$0 { model.story = nil } })) {
                StoryView()
                    .environment(model)
            }
        }
        .environment(\.zoom, zoom)
        .overlay(alignment: .bottom) {
            if let toast = model.toast {
                ToastView(toast: toast)
                    .padding(.bottom, model.path.isEmpty ? 104 : 20)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            await model.refresh(live: true)
            await model.live()
        }
        .photosPicker(isPresented: $picking, selection: $item, matching: .images, preferredItemEncoding: .compatible)
        .photosPicker(isPresented: $pickingSeveral, selection: $items, maxSelectionCount: AppModel.maxShots, selectionBehavior: .ordered, matching: .images, preferredItemEncoding: .compatible)
        .fullScreenCover(isPresented: $shooting) {
            CameraPicker { image in
                shooting = false
                guard let image else { return }
                Task {
                    guard let jpeg = try? Photo.shrink(image) else { return model.show(Photo.unreadable) }
                    await model.estimate([jpeg], preview: UIImage(data: jpeg) ?? image)
                }
            }
            .ignoresSafeArea()
        }
        .onChange(of: item) {
            guard let chosen = item else { return }
            item = nil
            Task { await publish([chosen]) }
        }
        .onChange(of: items) {
            guard !items.isEmpty else { return }
            let chosen = items
            items = []
            Task { await publish(chosen) }
        }
    }

    private func publish(_ chosen: [PhotosPickerItem]) async {
        do {
            var jpegs: [Data] = []
            for item in chosen {
                guard let data = try await item.loadTransferable(type: Data.self) else { throw APIError(status: 0, message: Photo.unreadable) }
                jpegs.append(try await Photo.shrink(data))
            }
            await model.estimate(jpegs, preview: jpegs.first.flatMap(UIImage.init(data:)) ?? UIImage())
        } catch {
            model.show((error as? APIError)?.message ?? Photo.unreadable)
        }
    }

    private func add(_ source: CameraButton.Source) {
        switch source {
        case .camera: shooting = true
        case .library: picking = true
        case .several: pickingSeveral = true
        }
    }

    private var empty: some View {
        VStack(spacing: 10) {
            Image(systemName: "fork.knife.circle")
                .font(.system(size: 48))
                .foregroundStyle(Color.muted)
            Text("Пока пусто. Сфоткай, что ешь, — будешь первым.")
                .foregroundStyle(Color.muted)
                .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 40)
    }

    @ViewBuilder
    private var incomingPill: some View {
        if !model.incoming.isEmpty {
            Button { model.showIncoming() } label: {
                Label("\(model.incoming.count) \(Format.plural(model.incoming.count, "новая", "новые", "новых"))", systemImage: "arrow.up")
                    .font(.subheadline.weight(.bold))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 10)
                    .background(Color.accentColor, in: Capsule())
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.35), radius: 10, y: 4)
            }
            .buttonStyle(Squish())
            .padding(.top, 8)
            .transition(.move(edge: .top).combined(with: .opacity))
            .accessibilityIdentifier("incoming")
        }
    }

    @ToolbarContentBuilder
    private var toolbar: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            if let me = model.me {
                NavigationLink(value: Route.person(me.id)) {
                    Avatar(path: me.avatar, name: me.name, size: 32)
                        .overlay(Circle().strokeBorder(Color.accentColor, lineWidth: 2).padding(-3))
                }
                .accessibilityLabel("Моё досье")
                .accessibilityIdentifier("me")
            }
        }
        ToolbarItem(placement: .principal) {
            Wordmark(size: 26)
                .onTapGesture { model.scrollToTop += 1 }
        }
        ToolbarItemGroup(placement: .topBarTrailing) {
            NavigationLink(value: Route.inbox) {
                Image(systemName: model.unread > 0 ? "bell.badge.fill" : "bell")
                    .symbolRenderingMode(.palette)
                    .foregroundStyle(Color.accentColor, Color.cream)
                    .symbolEffect(.bounce, value: model.unread)
                    .overlay(alignment: .topTrailing) {
                        if model.unread > 0 {
                            Text(Format.badge(model.unread))
                                .font(.system(size: 11, weight: .heavy, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(.white)
                                .padding(.horizontal, 5)
                                .frame(minWidth: 18, minHeight: 18)
                                .background(Color.accentColor, in: Capsule())
                                .overlay(Capsule().strokeBorder(Color.canvas, lineWidth: 2))
                                .offset(x: 10, y: -8)
                                .transition(.scale.combined(with: .opacity))
                        }
                    }
                    .animation(.spring(duration: 0.3), value: model.unread)
            }
            .accessibilityLabel(model.unread > 0 ? "Уведомления, новых: \(model.unread)" : "Уведомления")
            .accessibilityIdentifier("inbox")
            NavigationLink(value: Route.board) {
                Image(systemName: "crown.fill")
                    .foregroundStyle(Color.cheese)
            }
            .accessibilityLabel("Обжоры")
            .accessibilityIdentifier("board")
        }
    }

    @ViewBuilder
    private func destination(_ route: Route) -> some View {
        switch route {
        case .post(let id): PostView(id: id).zoomTarget(id, zoom)
        case .thread(let id, let comment): PostView(id: id, highlight: comment)
        case .person(let id): PersonView(id: id)
        case .board: BoardView()
        case .settings: SettingsView()
        case .blocked: BlockedView()
        case .inbox: InboxView()
        }
    }
}

struct DaySection: View {
    @Environment(AppModel.self) private var model
    @Environment(\.zoom) private var zoom
    let start: Millis
    let ids: [Int]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Text(Format.dayName(start)).font(.title3.weight(.bold))
                Spacer()
                if let day = model.days[start] {
                    Text(Format.dayStats(day))
                        .font(.caption.weight(.medium))
                        .foregroundStyle(Color.muted)
                        .monospacedDigit()
                }
            }
            .padding(.horizontal, 16)
            Grid3 {
                ForEach(ids, id: \.self) { id in
                    if let post = model.posts[id] {
                        NavigationLink(value: Route.post(id)) {
                            Tile(post: post).zoomSource(id, zoom)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("tile-\(id)")
                    }
                }
            }
            .padding(.horizontal, 4)
        }
    }
}

struct PendingTile: View {
    let pending: Pending

    var body: some View {
        HStack(spacing: 14) {
            Image(uiImage: pending.image)
                .resizable()
                .scaledToFill()
                .frame(width: 76, height: 76)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(.black.opacity(0.35)) }
                .overlay { ProgressView().tint(.white) }
                .overlay(alignment: .bottomTrailing) {
                    if pending.count > 1 {
                        Text("×\(pending.count)")
                            .font(.caption2.weight(.heavy))
                            .padding(.horizontal, 6).padding(.vertical, 2)
                            .background(Color.accentColor, in: Capsule())
                            .foregroundStyle(.white)
                            .padding(4)
                    }
                }
            VStack(alignment: .leading, spacing: 4) {
                Text("Нейросеть считает…").font(.headline)
                Text(pending.count > 1 ? "\(pending.count) фото в одну тарелку. Пара секунд." : "Обычно пара секунд.").font(.subheadline).foregroundStyle(Color.muted)
            }
            Spacer()
        }
        .padding(12)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .padding(.horizontal, 12)
        .accessibilityIdentifier("pending")
        .transition(.scale(scale: 0.9).combined(with: .opacity))
    }
}

struct CameraButton: View {
    enum Source { case camera, library, several }

    @Environment(AppModel.self) private var model
    let add: (Source) -> Void
    @State private var bounce = 0

    var body: some View {
        AddMenu(add: add) { face }
        .buttonStyle(Squish())
        .sensoryFeedback(.impact(weight: .medium), trigger: bounce)
        .simultaneousGesture(TapGesture().onEnded { bounce += 1 })
        .disabled(model.pending != nil)
        .padding(.bottom, 18)
        .accessibilityLabel("Сфоткать еду")
        .accessibilityIdentifier("camera")
    }

    private var face: some View {
        ZStack {
            Circle()
                .fill(LinearGradient(colors: [.accentColor, .ketchupDeep], startPoint: .topLeading, endPoint: .bottomTrailing))
            Image(systemName: model.pending == nil ? "camera.fill" : "hourglass")
                .font(.system(size: 28, weight: .bold))
                .foregroundStyle(.white)
                .contentTransition(.symbolEffect(.replace))
        }
        .frame(width: 74, height: 74)
        .overlay(Circle().strokeBorder(.white.opacity(0.18), lineWidth: 1))
        .shadow(color: Color.accentColor.opacity(0.45), radius: 18, y: 8)
    }
}

struct AddMenu<Face: View>: View {
    @Environment(AppModel.self) private var model
    let add: (CameraButton.Source) -> Void
    @ViewBuilder let face: Face

    var body: some View {
        Menu {
            Button { add(.library) } label: { Label("Выбрать из фото", systemImage: "photo.on.rectangle") }
            Button { add(.several) } label: { Label("Несколько блюд", systemImage: "square.stack") }
                .accessibilityIdentifier("several")
            if UIImagePickerController.isSourceTypeAvailable(.camera) {
                Button { add(.camera) } label: { Label("Снять тарелку", systemImage: "camera") }
            }
            if let me = model.me { Text("Осталось \(Format.estimates(me.left)) сегодня") }
        } label: {
            face
        }
        .menuOrder(.fixed)
    }
}

struct CameraPicker: UIViewControllerRepresentable {
    let done: (UIImage?) -> Void

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = .camera
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let done: (UIImage?) -> Void

        init(done: @escaping (UIImage?) -> Void) { self.done = done }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            done(info[.originalImage] as? UIImage)
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { done(nil) }
    }
}
