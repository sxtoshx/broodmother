import SwiftUI

enum ReportReason: String, CaseIterable, Identifiable {
    case notFood = "Это не еда"
    case insult = "Оскорбление"
    case indecent = "Неприличное"
    case spam = "Спам"
    case other = "Другое"

    var id: String { rawValue }
}

struct PostView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let id: Int
    var highlight: Int?

    @State private var comments: [Comment]?
    @State private var draft = ""
    @State private var replyTo: Comment?
    @State private var picked: [Someone] = []
    @State private var selection: TextSelection?
    @State private var flash: Int?
    @State private var jumped = false
    @State private var sent = 0
    @State private var sending = false
    @State private var missing = false
    @State private var heart = 0
    @State private var editing = false
    @State private var fixing = false
    @State private var deleting = false
    @State private var reportingPost = false
    @State private var reportingComment: Comment?
    @State private var blocking: (id: Int, name: String)?
    @FocusState private var typing: Bool

    private var post: Post? { model.posts[id] }

    var body: some View {
        Group {
            if let post {
                content(post)
            } else if missing {
                ContentUnavailableView("Тарелки нет", systemImage: "fork.knife", description: Text("Её удалили, или фото уже убрали из ленты."))
            } else {
                ProgressView()
            }
        }
        .background(Color.canvas)
        .navigationTitle(post.map { $0.mine ? "Моя тарелка" : $0.name } ?? "")
        .environment(\.openURL, OpenURLAction { url in
            guard let person = CommentText.person(url) else { return .systemAction }
            model.path.append(.person(person))
            return .handled
        })
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let post {
                ToolbarItem(placement: .topBarTrailing) { menu(post) }
            }
        }
        .task {
            if post == nil {
                do { _ = try await model.post(id) } catch { missing = true }
            }
        }
        .task(id: id) {
            while !Task.isCancelled {
                if let list = try? await model.thread(id) {
                    if !sending { withAnimation(.spring(duration: 0.3)) { comments = list } }
                } else if comments == nil {
                    comments = []
                }
                try? await Task.sleep(for: AppModel.commentPoll)
            }
        }
        .sheet(isPresented: $editing) {
            if let post { EditSheet(post: post) }
        }
        .sheet(isPresented: $fixing) {
            if let post { FixSheet(post: post) }
        }
        .confirmationDialog("Удалить тарелку?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Удалить", role: .destructive) { Task { await model.delete(id) } }
        } message: {
            Text("Фото, реакции и комментарии пропадут насовсем.")
        }
        .confirmationDialog("Что не так с тарелкой?", isPresented: $reportingPost, titleVisibility: .visible) {
            ForEach(ReportReason.allCases) { reason in
                Button(reason.rawValue) { Task { await model.report(meal: id, text: reason.rawValue) } }
            }
        } message: {
            Text("Жалоба уйдёт автору приложения, он посмотрит в течение суток.")
        }
        .confirmationDialog("Что не так с комментарием?", isPresented: Binding(get: { reportingComment != nil }, set: { if !$0 { reportingComment = nil } }), titleVisibility: .visible, presenting: reportingComment) { comment in
            ForEach(ReportReason.allCases.filter { $0 != .notFood }) { reason in
                Button(reason.rawValue) { Task { await model.report(comment: comment.id, text: reason.rawValue) } }
            }
        }
        .confirmationDialog(blocking.map { "Заблокировать \($0.name)?" } ?? "", isPresented: Binding(get: { blocking != nil }, set: { if !$0 { blocking = nil } }), titleVisibility: .visible, presenting: blocking) { person in
            Button("Заблокировать", role: .destructive) { Task { await model.block(person.id, name: person.name) } }
        } message: { _ in
            Text("Ты перестанешь видеть его тарелки и комментарии. Разблокировать можно в настройках.")
        }
    }

    private func content(_ post: Post) -> some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    photo(post)
                    author(post)
                    numbers(post)
                    reactions(post, proxy: proxy)
                    if let joke = post.joke, !joke.isEmpty {
                        Label { Text(joke) } icon: { Image(systemName: "sparkles").foregroundStyle(Color.cheese) }
                            .font(.callout)
                            .padding(14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                            .accessibilityIdentifier("joke")
                    }
                    if let line = Format.joke(post) {
                        Text(line).font(.footnote).foregroundStyle(Color.muted)
                    }
                    thread(post)
                    Color.clear.frame(height: 1).id("end")
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 16)
            }
            .scrollDismissesKeyboard(.interactively)
            .safeAreaInset(edge: .bottom) { composer(post, proxy: proxy) }
            .task(id: comments?.count) { await jump(proxy) }
        }
    }

    private func jump(_ proxy: ScrollViewProxy) async {
        guard let highlight, !jumped, comments?.contains(where: { $0.id == highlight }) == true else { return }
        jumped = true
        try? await Task.sleep(for: .milliseconds(300))
        withAnimation(.spring(duration: 0.45)) { proxy.scrollTo("comment-\(highlight)", anchor: .center) }
        withAnimation(.easeOut(duration: 0.2)) { flash = highlight }
        try? await Task.sleep(for: .seconds(1.8))
        withAnimation(.easeOut(duration: 0.6)) { flash = nil }
    }

    private func photo(_ post: Post) -> some View {
        PhotoPager(post: post)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .overlay {
                if heart > 0 {
                    Text("❤️")
                        .font(.system(size: 96))
                        .phaseAnimator([0, 1, 2], trigger: heart) { view, phase in
                            view.scaleEffect(phase == 1 ? 1.15 : 0.5).opacity(phase == 1 ? 1 : 0)
                        } animation: { _ in .spring(duration: 0.35) }
                }
            }
            .onTapGesture(count: 2) {
                guard !post.mine else { return }
                heart += 1
                if post.reaction == nil { Task { await model.react(post.id, .heart) } }
            }
            .sensoryFeedback(.impact(weight: .light), trigger: heart)
            .padding(.top, 8)
            .accessibilityIdentifier("photo")
    }

    private func author(_ post: Post) -> some View {
        HStack(spacing: 10) {
            NavigationLink(value: Route.person(post.author)) {
                HStack(spacing: 10) {
                    Avatar(path: post.avatar, name: post.name, size: 40)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(post.name).font(.headline)
                        Text(Format.when(post.at)).font(.caption).foregroundStyle(Color.muted)
                    }
                }
            }
            .buttonStyle(.plain)
            Spacer()
            ForEach(post.wins, id: \.self) { win in
                Label(win.kind.title, systemImage: "trophy.fill")
                    .font(.caption2.weight(.bold))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 5)
                    .background(Color.cheese.opacity(0.18), in: Capsule())
                    .foregroundStyle(Color.cheese)
            }
        }
    }

    private func numbers(_ post: Post) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(Format.kcal(post))
                .font(.system(.largeTitle, design: .rounded, weight: .heavy))
                .foregroundStyle(post.kcalMin == nil ? Color.muted : Color.cream)
                .contentTransition(.numericText())
                .accessibilityIdentifier("kcal")
            if let detail = post.detail {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(Array(detail.items.enumerated()), id: \.offset) { _, dish in
                        HStack {
                            Text(dish.name)
                            Spacer()
                            Text("\(Format.number(dish.grams)) г · \(Format.number(dish.kcal)) ккал")
                                .foregroundStyle(Color.muted)
                                .monospacedDigit()
                        }
                        .font(.subheadline)
                    }
                    Text("Б \(detail.protein) · Ж \(detail.fat) · У \(detail.carbs) г · уверенность \(detail.confidence)")
                        .font(.caption)
                        .foregroundStyle(Color.muted)
                }
                .padding(14)
                .background(Color.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            } else {
                Text(post.items.joined(separator: ", "))
                    .font(.headline)
                    .foregroundStyle(Color.cream)
            }
        }
    }

    private func reactions(_ post: Post, proxy: ScrollViewProxy) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        ForEach(Reaction.allCases) { reaction in
                            ReactionChip(reaction: reaction, count: post.count(reaction), chosen: post.reaction == reaction) {
                                Task { await model.react(post.id, post.reaction == reaction ? nil : reaction) }
                            }
                            .disabled(post.mine)
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
                .mask(LinearGradient(stops: [.init(color: .black, location: 0.9), .init(color: .clear, location: 1)], startPoint: .leading, endPoint: .trailing))
                CommentChip(count: post.comments) {
                    typing = true
                    withAnimation(.spring(duration: 0.45)) { proxy.scrollTo("comments", anchor: .top) }
                }
            }
            .sensoryFeedback(.selection, trigger: post.reaction)
            Text(likersLine(post))
                .font(.caption)
                .foregroundStyle(Color.muted)
        }
    }

    private func likersLine(_ post: Post) -> String {
        if post.mine && post.likes == 0 { return "Свою тарелку оценить нельзя — ждём реакций от других." }
        if post.likes == 0 { return "Любая реакция — голос за блюдо дня." }
        let rest = post.likes - post.likers.count
        return "Оценили: " + post.likers.joined(separator: ", ") + (rest > 0 ? " и ещё \(rest)" : "")
    }

    private func thread(_ post: Post) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(post.comments == 0 ? "Комментарии" : "Комментарии · \(post.comments)")
                .font(.headline)
                .id("comments")
            if let comments {
                if comments.isEmpty {
                    Text("Пока тихо. Напиши первым.").font(.subheadline).foregroundStyle(Color.muted)
                }
                ForEach(Branch.of(comments)) { branch in
                    VStack(alignment: .leading, spacing: 12) {
                        row(branch.root, small: false)
                        ForEach(branch.replies) { reply in
                            row(reply, small: true).padding(.leading, CommentRow.indent)
                        }
                    }
                }
            } else {
                ForEach(0..<2, id: \.self) { _ in Ghost().frame(height: 44) }
            }
        }
        .padding(.top, 6)
    }

    private func row(_ comment: Comment, small: Bool) -> some View {
        CommentRow(comment: comment, small: small, lit: flash == comment.id) { reply(comment) }
            .id("comment-\(comment.id)")
            .contextMenu {
                Button { reply(comment) } label: { Label("Ответить", systemImage: "arrowshape.turn.up.left") }
                Button { UIPasteboard.general.string = comment.text } label: { Label("Скопировать", systemImage: "doc.on.doc") }
                if comment.removable {
                    Button(role: .destructive) { Task { await remove(comment) } } label: { Label("Удалить", systemImage: "trash") }
                }
                if !comment.mine {
                    Button { reportingComment = comment } label: { Label("Пожаловаться", systemImage: "exclamationmark.bubble") }
                    Button(role: .destructive) { blocking = (comment.author, comment.name) } label: { Label("Заблокировать \(comment.name)", systemImage: "hand.raised") }
                }
            }
    }

    private var people: [Someone] {
        let author = post.map { [Someone(id: $0.author, name: $0.name, avatar: $0.avatar)] } ?? []
        let thread = (comments ?? []).reversed().map { Someone(id: $0.author, name: $0.name, avatar: $0.avatar) }
        let fresh = model.fresh.map { Someone(id: $0.id, name: $0.name, avatar: $0.avatar) }
        let feed = model.feed.compactMap { model.posts[$0] }.map { Someone(id: $0.author, name: $0.name, avatar: $0.avatar) }
        return Mentioning.people([author, thread, fresh, feed], except: model.me?.id)
    }

    private var suggestions: [Someone] { Mentioning(draft)?.matches(people) ?? [] }

    private func pick(_ person: Someone) {
        guard let mentioning = Mentioning(draft) else { return }
        draft.replaceSubrange(mentioning.range, with: "@\(person.name) ")
        selection = TextSelection(insertionPoint: draft.endIndex)
        picked.append(person)
    }

    private func suggestionList(_ list: [Someone]) -> some View {
        VStack(spacing: 0) {
            ForEach(list) { person in
                Button { pick(person) } label: {
                    HStack(spacing: 10) {
                        Avatar(path: person.avatar, name: person.name, size: 28)
                        Text(person.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.cream)
                        Spacer()
                    }
                    .padding(.horizontal, 12)
                    .frame(height: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityIdentifier("mention-\(person.id)")
                if person.id != list.last?.id { Divider().overlay(Color.line).padding(.leading, 50) }
            }
        }
        .background(Color.raised, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color.line))
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }

    private func composer(_ post: Post, proxy: ScrollViewProxy) -> some View {
        let list = suggestions
        return VStack(spacing: 6) {
            if !list.isEmpty { suggestionList(list) }
            if let replyTo {
                HStack(spacing: 6) {
                    Image(systemName: "arrowshape.turn.up.left.fill").font(.caption2)
                    Text("Ответ \(replyTo.name)").font(.caption.weight(.semibold))
                    Spacer()
                    Button { cancelReply() } label: { Image(systemName: "xmark.circle.fill").frame(width: 32, height: 28) }
                        .accessibilityLabel("Не отвечать")
                }
                .foregroundStyle(Color.muted)
                .padding(.horizontal, 6)
                .accessibilityIdentifier("replying")
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Комментарий", text: $draft, selection: $selection, axis: .vertical)
                    .lineLimit(1...5)
                    .focused($typing)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .accessibilityIdentifier("comment-field")
                    .onChange(of: draft) { if draft.count > AppModel.maxComment { draft = String(draft.prefix(AppModel.maxComment)) } }
                Button { Task { await send(post, proxy: proxy) } } label: {
                    Image(systemName: sending ? "hourglass" : "arrow.up")
                        .font(.system(size: 17, weight: .bold))
                        .frame(width: 40, height: 40)
                        .background(canSend ? Color.accentColor : Color.raised, in: Circle())
                        .foregroundStyle(.white)
                }
                .disabled(!canSend)
                .accessibilityLabel("Отправить")
                .accessibilityIdentifier("comment-send")
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 8)
        .background(.bar)
        .animation(.spring(duration: 0.3), value: list.map(\.id))
        .animation(.spring(duration: 0.3), value: replyTo?.id)
        .sensoryFeedback(.success, trigger: sent)
    }

    private var canSend: Bool { !sending && !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    private func reply(_ comment: Comment) {
        if let previous = replyTo {
            if draft.hasPrefix("@\(previous.name) ") { draft.removeFirst(previous.name.count + 2) }
            picked.removeAll { $0.id == previous.author }
        }
        replyTo = comment
        if !comment.mine {
            picked.append(Someone(id: comment.author, name: comment.name, avatar: comment.avatar))
            if !draft.hasPrefix("@\(comment.name)") { draft = "@\(comment.name) " + draft }
        }
        selection = TextSelection(insertionPoint: draft.endIndex)
        typing = true
    }

    private func cancelReply() {
        if let replyTo {
            if draft.hasPrefix("@\(replyTo.name) ") { draft.removeFirst(replyTo.name.count + 2) }
            picked.removeAll { $0.id == replyTo.author }
        }
        replyTo = nil
        selection = nil
    }

    private var mentionable: [Someone] {
        picked + people.filter { person in !picked.contains { $0.name == person.name } }
    }

    private func send(_ post: Post, proxy: ScrollViewProxy) async {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        sending = true
        defer { sending = false }
        if let list = await model.say(post.id, text: text, parent: replyTo, mentions: Mentioning.mentioned(mentionable, in: text)) {
            let mine = list.last { $0.mine }?.id
            withAnimation(.spring(duration: 0.3)) { comments = list }
            draft = ""
            selection = nil
            replyTo = nil
            picked = []
            sent += 1
            try? await Task.sleep(for: .milliseconds(100))
            withAnimation { proxy.scrollTo(mine.map { "comment-\($0)" } ?? "end", anchor: .center) }
        }
    }

    private func remove(_ comment: Comment) async {
        if let list = await model.unsay(comment.id, on: id) {
            withAnimation(.spring(duration: 0.3)) { comments = list }
        }
    }

    private func menu(_ post: Post) -> some View {
        Menu {
            if post.mine {
                let open = Date.now < Format.date(post.detail?.until ?? 0)
                Button { editing = true } label: { Label("Поправить граммы", systemImage: "slider.horizontal.3") }
                    .disabled(!open)
                Button { fixing = true } label: { Label("Пересчитать", systemImage: "arrow.triangle.2.circlepath") }
                    .disabled(!open)
            } else {
                Button { reportingPost = true } label: { Label("Пожаловаться", systemImage: "exclamationmark.bubble") }
                Button(role: .destructive) { blocking = (post.author, post.name) } label: { Label("Заблокировать \(post.name)", systemImage: "hand.raised") }
            }
            if post.canDelete {
                Button(role: .destructive) { deleting = true } label: { Label("Удалить", systemImage: "trash") }
            }
        } label: {
            Image(systemName: "ellipsis.circle")
        }
        .accessibilityLabel("Ещё")
        .accessibilityIdentifier("post-menu")
    }
}

struct CommentRow: View {
    static let indent: CGFloat = 42

    let comment: Comment
    var small = false
    var lit = false
    let reply: () -> Void

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            NavigationLink(value: Route.person(comment.author)) {
                Avatar(path: comment.avatar, name: comment.name, size: small ? 26 : 32)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(comment.name)
            VStack(alignment: .leading, spacing: 3) {
                Text(comment.name).font(.subheadline.weight(.bold))
                Text(CommentText.attributed(comment))
                    .font(.subheadline)
                    .foregroundStyle(Color.cream)
                    .tint(Color.cheese)
                    .fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 14) {
                    Text(Format.ago(comment.at))
                    if !comment.mine {
                        Button("Ответить", action: reply)
                            .fontWeight(.semibold)
                            .frame(minHeight: 28)
                            .contentShape(Rectangle())
                            .accessibilityIdentifier("reply-\(comment.id)")
                    }
                }
                .font(.caption)
                .foregroundStyle(Color.muted)
                .buttonStyle(.plain)
            }
            Spacer(minLength: 0)
        }
        .padding(6)
        .background(lit ? Color.cheese.opacity(0.16) : .clear, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .padding(-6)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("comment-\(comment.id)")
    }
}

enum CommentText {
    static func link(_ person: Int) -> URL { URL(string: "kalorii://person/\(person)")! }

    static func person(_ url: URL) -> Int? {
        url.scheme == "kalorii" && url.host == "person" ? Int(url.lastPathComponent) : nil
    }

    static func attributed(_ comment: Comment) -> AttributedString {
        var text = AttributedString(comment.text)
        let named = (comment.mentions ?? []).map { (name: $0.name, id: Optional($0.id)) } + (comment.replyToName.map { [(name: $0, id: Int?.none)] } ?? [])
        for (name, id) in named.sorted(by: { $0.name.count > $1.name.count }) {
            var rest = text.startIndex..<text.endIndex
            while let found = text[rest].range(of: "@\(name)") {
                if text[found].link == nil {
                    text[found].inlinePresentationIntent = .stronglyEmphasized
                    if let id { text[found].link = link(id) } else { text[found].foregroundColor = Color.cheese }
                }
                rest = found.upperBound..<text.endIndex
            }
        }
        return text
    }
}

struct CommentChip: View {
    let count: Int
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: "bubble.left.fill").font(.system(size: 15, weight: .semibold))
                if count > 0 { Text("\(count)").font(.subheadline.weight(.bold)).monospacedDigit() }
            }
            .padding(.horizontal, 12)
            .frame(height: 40)
            .background(Color.card, in: Capsule())
            .overlay(Capsule().strokeBorder(Color.line))
            .foregroundStyle(Color.cream)
        }
        .buttonStyle(Squish())
        .accessibilityLabel("Комментарии, \(count)")
        .accessibilityIdentifier("comment-chip")
    }
}

struct PhotoPager: View {
    @Environment(AppModel.self) private var model
    let post: Post
    @State private var page: Int?

    var body: some View {
        let pictures = post.pictures
        Group {
            if pictures.count == 1 {
                RemoteImage(url: model.url(pictures[0]), pixels: 1200)
                    .accessibilityHidden(true)
            } else {
                ScrollView(.horizontal) {
                    LazyHStack(spacing: 0) {
                        ForEach(Array(pictures.enumerated()), id: \.offset) { index, path in
                            RemoteImage(url: model.url(path), pixels: 1200)
                                .containerRelativeFrame([.horizontal, .vertical])
                                .id(index)
                                .accessibilityHidden(true)
                        }
                    }
                    .scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging)
                .scrollIndicators(.hidden)
                .scrollPosition(id: $page)
                .overlay(alignment: .bottom) { Dots(count: pictures.count, current: page ?? 0).padding(.bottom, 12) }
                .overlay(alignment: .topTrailing) {
                    Text("\((page ?? 0) + 1)/\(pictures.count)")
                        .font(.caption.weight(.bold)).monospacedDigit()
                        .padding(.horizontal, 9).padding(.vertical, 4)
                        .background(.black.opacity(0.5), in: Capsule())
                        .foregroundStyle(.white)
                        .padding(12)
                        .contentTransition(.numericText())
                        .animation(.snappy, value: page)
                        .accessibilityLabel("Фото \((page ?? 0) + 1) из \(pictures.count)")
                        .accessibilityIdentifier("page")
                }
                .sensoryFeedback(.selection, trigger: page)
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(post.items.isEmpty ? "Фото тарелки" : "Фото: \(post.items.joined(separator: ", "))")
    }
}

struct Dots: View {
    let count: Int
    let current: Int

    var body: some View {
        HStack(spacing: 5) {
            ForEach(0..<count, id: \.self) { index in
                Capsule()
                    .fill(.white.opacity(index == current ? 1 : 0.5))
                    .frame(width: index == current ? 16 : 6, height: 6)
            }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 6)
        .background(.black.opacity(0.35), in: Capsule())
        .animation(.snappy(duration: 0.25), value: current)
        .accessibilityHidden(true)
    }
}

struct EditSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let post: Post
    @State private var grams: [Int: Int] = [:]
    @State private var saving = false

    private var base: [Dish] { post.detail?.base ?? [] }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ForEach(Array(base.enumerated()), id: \.offset) { index, dish in
                        let value = grams[index] ?? 0
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(dish.name).font(.headline)
                                Spacer()
                                Text(value == 0 ? "убрано" : "\(Format.number(kcal(dish, value))) ккал")
                                    .foregroundStyle(Color.muted)
                                    .monospacedDigit()
                            }
                            Stepper(value: Binding(get: { grams[index] ?? 0 }, set: { grams[index] = $0 }), in: 0...max(dish.grams * 3, 30), step: 10) {
                                Text(value == 0 ? "0 г" : "\(Format.number(value)) г").monospacedDigit()
                            }
                        }
                    }
                } footer: {
                    Text("Нейросеть не спрашиваем, калории пересчитаются по граммам. Чтобы убрать блюдо, поставь 0 г.")
                }
            }
            .navigationTitle("Граммы")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Отмена") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Готово") { Task { await save() } }
                        .disabled(saving || !grams.values.contains { $0 > 0 })
                }
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            guard grams.isEmpty, let detail = post.detail else { return }
            for item in detail.items { grams[item.base ?? 0] = item.grams }
        }
    }

    private func kcal(_ dish: Dish, _ value: Int) -> Int {
        dish.grams > 0 ? Int((Double(dish.kcal) * Double(value) / Double(dish.grams)).rounded()) : dish.kcal
    }

    private func save() async {
        saving = true
        defer { saving = false }
        let parts = grams.filter { $0.value > 0 }.sorted { $0.key < $1.key }.map { (base: $0.key, grams: $0.value) }
        if await model.edit(post.id, parts: parts) { dismiss() }
    }
}

struct FixSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let post: Post
    @State private var note = ""
    @State private var asking = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Например: это курица, а не свинина", text: $note, axis: .vertical)
                        .lineLimit(2...4)
                        .focused($focused)
                        .onChange(of: note) { if note.count > AppModel.maxNote { note = String(note.prefix(AppModel.maxNote)) } }
                } footer: {
                    Text("Нейросеть посмотрит на фото ещё раз с твоей поправкой. Это стоит одну оценку\(model.me.map { ", сегодня осталось \(Format.estimates($0.left))" } ?? "").")
                }
            }
            .navigationTitle("Пересчитать")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Отмена") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if asking {
                        ProgressView()
                    } else {
                        Button("Пересчитать") { Task { await ask() } }
                            .disabled(note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
            }
            .onAppear { focused = true }
        }
        .presentationDetents([.medium])
    }

    private func ask() async {
        asking = true
        defer { asking = false }
        if await model.fix(post.id, note: note.trimmingCharacters(in: .whitespacesAndNewlines)) { dismiss() }
    }
}
