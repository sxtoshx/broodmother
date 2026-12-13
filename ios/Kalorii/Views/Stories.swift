import SwiftUI

struct StoriesRow: View {
    @Environment(AppModel.self) private var model
    let add: (CameraButton.Source) -> Void

    var body: some View {
        ScrollView(.horizontal) {
            HStack(alignment: .top, spacing: 14) {
                Button { add(UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .library) } label: {
                    VStack(spacing: 6) {
                        ZStack {
                            Circle().fill(Color.card)
                            Circle().strokeBorder(Color.line, style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
                            Image(systemName: "plus")
                                .font(.system(size: 26, weight: .bold))
                                .foregroundStyle(Color.accentColor)
                        }
                        .frame(width: 68, height: 68)
                        Text("Я поел").font(.caption).foregroundStyle(Color.muted)
                    }
                }
                .buttonStyle(Squish())
                .accessibilityIdentifier("ate")
                ForEach(model.fresh) { person in
                    Button { model.story = Story(person: person.id, meal: firstUnseen(person)) } label: {
                        Ring(person: person, seen: person.meals.allSatisfy { model.seen.contains($0.id) }, me: person.id == model.me?.id)
                    }
                    .buttonStyle(Squish())
                    .accessibilityIdentifier("story-\(person.id)")
                }
                if !model.loaded {
                    ForEach(0..<4, id: \.self) { _ in
                        VStack(spacing: 6) {
                            Circle().fill(Color.raised).frame(width: 68, height: 68)
                            Capsule().fill(Color.raised).frame(width: 44, height: 10)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
        }
        .scrollIndicators(.hidden)
    }

    private func firstUnseen(_ person: Fresh) -> Int {
        (person.meals.first { !model.seen.contains($0.id) } ?? person.meals.first)?.id ?? 0
    }
}

struct Ring: View {
    let person: Fresh
    let seen: Bool
    let me: Bool

    var body: some View {
        VStack(spacing: 6) {
            ZStack(alignment: .bottomTrailing) {
                Avatar(path: person.avatar, name: person.name, size: 60)
                    .padding(4)
                    .overlay {
                        Circle().strokeBorder(seen ? AnyShapeStyle(Color.line) : AnyShapeStyle(.ring), lineWidth: 3)
                    }
                if let streak = person.streak, streak >= AppModel.flameFrom {
                    Flame(days: streak).offset(x: 4, y: 2)
                }
            }
            Text(me ? "Ты" : person.name)
                .font(.caption)
                .foregroundStyle(seen ? Color.muted : Color.cream)
                .lineLimit(1)
                .frame(width: 72)
        }
    }
}

struct PinsRow: View {
    @Environment(AppModel.self) private var model
    @Environment(\.zoom) private var zoom

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Лучшие", systemImage: "pin.fill")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Color.muted)
                .padding(.horizontal, 16)
            HStack(spacing: 8) {
                ForEach(Period.allCases, id: \.self) { period in
                    card(period)
                }
            }
            .padding(.horizontal, 12)
        }
    }

    @ViewBuilder
    private func card(_ period: Period) -> some View {
        let pin = model.pins?[period]
        let post = pin?.meal.flatMap { model.posts[$0.id] ?? $0 }
        let content = VStack(alignment: .leading, spacing: 6) {
            Group {
                if let post {
                    RemoteImage(url: model.url(post.photo), pixels: 360)
                        .zoomSource(post.id, zoom)
                } else {
                    ZStack {
                        Color.raised
                        Image(systemName: "trophy")
                            .font(.title2)
                            .foregroundStyle(Color.muted)
                    }
                }
            }
            .aspectRatio(1, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            Text(period.title)
                .font(.caption.weight(.bold))
                .lineLimit(1)
            Text(post.map { "\($0.name) · \($0.likes) \(Format.plural($0.likes, "голос", "голоса", "голосов"))" } ?? Format.revealText(period))
                .font(.caption2)
                .foregroundStyle(Color.muted)
                .lineLimit(2, reservesSpace: true)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        if let post {
            NavigationLink(value: Route.post(post.id)) { content }
                .buttonStyle(.plain)
                .accessibilityIdentifier("pin-\(period.rawValue)")
        } else {
            content
        }
    }
}

struct MayorCard: View {
    let mayor: Mayor

    var body: some View {
        NavigationLink(value: Route.person(mayor.id)) {
            HStack(spacing: 12) {
                Avatar(path: mayor.avatar, name: mayor.name, size: 44)
                    .overlay(alignment: .top) {
                        Image(systemName: "crown.fill")
                            .font(.system(size: 14))
                            .foregroundStyle(Color.cheese)
                            .offset(y: -12)
                    }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Мэр недели: \(mayor.name)").font(.headline).foregroundStyle(Color.cream)
                    Text(mayor.kcal.map { "Прошлая неделя, \(Format.number($0)) ккал" } ?? "Прошлая неделя")
                        .font(.subheadline)
                        .foregroundStyle(Color.muted)
                }
                Spacer()
                Image(systemName: "chevron.right").foregroundStyle(Color.muted)
            }
            .padding(14)
            .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Color.cheese.opacity(0.35)))
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 12)
        .accessibilityIdentifier("mayor")
    }
}

struct StoryView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var progress: CGFloat = 0
    @State private var paused = false
    @State private var heart = 0
    @GestureState private var drag: CGFloat = 0

    static let seconds = 5.0

    private var personIndex: Int? {
        guard let story = model.story else { return nil }
        return model.fresh.firstIndex { $0.id == story.person }
    }

    private var person: Fresh? { personIndex.map { model.fresh[$0] } }

    private var mealIndex: Int? {
        guard let story = model.story else { return nil }
        return person?.meals.firstIndex { $0.id == story.meal }
    }

    private var post: Post? {
        guard let person, let mealIndex else { return nil }
        let meal = person.meals[mealIndex]
        return model.posts[meal.id] ?? meal
    }

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            if let person, let post, let current = mealIndex {
                RemoteImage(url: model.url(post.photo), pixels: 1200, placeholder: .black)
                    .scaledToFit()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .ignoresSafeArea()
                    .overlay {
                        HStack(spacing: 0) {
                            Color.clear.contentShape(Rectangle()).onTapGesture { step(-1) }
                            Color.clear.contentShape(Rectangle()).onTapGesture { step(1) }
                        }
                    }
                    .onTapGesture(count: 2) { like(post) }
                VStack(spacing: 0) {
                    bars(count: person.meals.count, current: current)
                    header(person: person, post: post)
                    Spacer()
                    footer(post)
                }
                .padding(.horizontal, 12)
                if heart > 0 {
                    Text("❤️")
                        .font(.system(size: 110))
                        .phaseAnimator([0, 1, 2], trigger: heart) { view, phase in
                            view.scaleEffect(phase == 1 ? 1.15 : 0.6).opacity(phase == 1 ? 1 : 0)
                        } animation: { _ in .spring(duration: 0.35) }
                        .allowsHitTesting(false)
                }
            }
        }
        .offset(y: max(0, drag))
        .gesture(DragGesture().updating($drag) { value, state, _ in state = value.translation.height }.onEnded { value in
            if value.translation.height > 120 { close() }
        })
        .statusBarHidden()
        .task(id: model.story) { await play() }
    }

    private func bars(count: Int, current: Int) -> some View {
        HStack(spacing: 4) {
            ForEach(0..<count, id: \.self) { index in
                GeometryReader { geometry in
                    Capsule().fill(.white.opacity(0.3))
                        .overlay(alignment: .leading) {
                            Capsule().fill(.white)
                                .frame(width: geometry.size.width * (index < current ? 1 : index == current ? progress : 0))
                        }
                }
                .frame(height: 3)
            }
        }
        .padding(.top, 8)
    }

    private func header(person: Fresh, post: Post) -> some View {
        HStack(spacing: 10) {
            Button { open(.person(person.id)) } label: {
                HStack(spacing: 10) {
                    Avatar(path: person.avatar, name: person.name, size: 34)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(person.id == model.me?.id ? "Ты" : person.name).font(.subheadline.weight(.bold))
                        Text(Format.ago(post.at)).font(.caption).opacity(0.75)
                    }
                }
            }
            .buttonStyle(.plain)
            Spacer()
            Button { close() } label: {
                Image(systemName: "xmark").font(.title3.weight(.bold)).padding(8)
            }
            .accessibilityLabel("Закрыть")
            .accessibilityIdentifier("story-close")
        }
        .foregroundStyle(.white)
        .padding(.top, 10)
    }

    private func footer(_ post: Post) -> some View {
        HStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 4) {
                Text(post.items.prefix(3).joined(separator: ", ")).font(.headline).lineLimit(2)
                Text(Format.kcal(post)).font(.subheadline.weight(.semibold)).foregroundStyle(Color.cheese)
            }
            Spacer()
            Button { open(.post(post.id)) } label: {
                Label("Открыть", systemImage: "bubble.left.fill")
                    .font(.subheadline.weight(.bold))
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
            }
            .buttonStyle(Squish())
        }
        .foregroundStyle(.white)
        .padding(.bottom, 12)
    }

    private func play() async {
        guard let story = model.story, let post else { return }
        model.markSeen(post.id)
        progress = 0
        let steps = 50
        for _ in 0..<steps {
            try? await Task.sleep(for: .seconds(Self.seconds / Double(steps)))
            if Task.isCancelled || model.story != story { return }
            withAnimation(.linear(duration: Self.seconds / Double(steps))) { progress += 1 / CGFloat(steps) }
        }
        step(1)
    }

    private func step(_ delta: Int) {
        guard let place = personIndex, let current = mealIndex else { return close() }
        let meals = model.fresh[place].meals, next = current + delta
        if meals.indices.contains(next) {
            model.story = Story(person: model.fresh[place].id, meal: meals[next].id)
        } else if next < 0, place > 0, let last = model.fresh[place - 1].meals.last {
            model.story = Story(person: model.fresh[place - 1].id, meal: last.id)
        } else if next >= meals.count, place + 1 < model.fresh.count, let first = model.fresh[place + 1].meals.first {
            model.story = Story(person: model.fresh[place + 1].id, meal: first.id)
        } else if next >= meals.count {
            close()
        }
    }

    private func like(_ post: Post) {
        guard !post.mine else { return }
        heart += 1
        if post.reaction == nil { Task { await model.react(post.id, .heart) } }
    }

    private func open(_ route: Route) {
        model.story = nil
        model.path.append(route)
    }

    private func close() {
        model.story = nil
        dismiss()
    }
}
