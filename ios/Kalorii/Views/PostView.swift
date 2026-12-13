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

    @State private var comments: [Comment]?
    @State private var draft = ""
    @State private var replyTo: Comment?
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
                    reactions(post)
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
        }
    }

    private func photo(_ post: Post) -> some View {
        RemoteImage(url: model.url(post.photo), pixels: 1200)
            .aspectRatio(1, contentMode: .fit)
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
                        Text(post.mine ? "Ты" : post.name).font(.headline)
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

    private func reactions(_ post: Post) -> some View {
        VStack(alignment: .leading, spacing: 8) {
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
            .sensoryFeedback(.selection, trigger: post.reaction)
            Text(likersLine(post))
                .font(.caption)
                .foregroundStyle(Color.muted)
        }
    }

    private func likersLine(_ post: Post) -> String {
        if post.mine && post.likes == 0 { return "Свою тарелку оценить нельзя — ждём реакций от других." }
        if post.likes == 0 { return "Любая реакция — голос за блюдо дня." }
        let names = post.likers.map { $0 == model.me?.name ? "ты" : $0 }
        let rest = post.likes - names.count
        return "Оценили: " + names.joined(separator: ", ") + (rest > 0 ? " и ещё \(rest)" : "")
    }

    private func thread(_ post: Post) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(post.comments == 0 ? "Комментарии" : "Комментарии · \(post.comments)")
                .font(.headline)
            if let comments {
                if comments.isEmpty {
                    Text("Пока тихо. Напиши первым.").font(.subheadline).foregroundStyle(Color.muted)
                }
                ForEach(comments) { comment in
                    CommentRow(comment: comment, me: model.me?.id)
                        .contextMenu {
                            Button { reply(comment) } label: { Label("Ответить", systemImage: "arrowshape.turn.up.left") }
                            if comment.removable {
                                Button(role: .destructive) { Task { await remove(comment) } } label: { Label("Удалить", systemImage: "trash") }
                            }
                            if !comment.mine {
                                Button { reportingComment = comment } label: { Label("Пожаловаться", systemImage: "exclamationmark.bubble") }
                                Button(role: .destructive) { blocking = (comment.author, comment.name) } label: { Label("Заблокировать \(comment.name)", systemImage: "hand.raised") }
                            }
                        }
                        .onTapGesture(count: 2) { reply(comment) }
                }
            } else {
                ForEach(0..<2, id: \.self) { _ in Ghost().frame(height: 44) }
            }
        }
        .padding(.top, 6)
    }

    private func composer(_ post: Post, proxy: ScrollViewProxy) -> some View {
        VStack(spacing: 6) {
            if let replyTo {
                HStack {
                    Text("Ответ \(replyTo.name)").font(.caption.weight(.semibold)).foregroundStyle(Color.muted)
                    Spacer()
                    Button { self.replyTo = nil } label: { Image(systemName: "xmark.circle.fill") }
                        .foregroundStyle(Color.muted)
                }
                .padding(.horizontal, 6)
            }
            HStack(alignment: .bottom, spacing: 8) {
                TextField("Комментарий", text: $draft, axis: .vertical)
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
    }

    private var canSend: Bool { !sending && !draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    private func reply(_ comment: Comment) {
        replyTo = comment
        if !draft.hasPrefix("@") { draft = "@\(comment.name) " + draft }
        typing = true
    }

    private func send(_ post: Post, proxy: ScrollViewProxy) async {
        let text = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        sending = true
        defer { sending = false }
        if let list = await model.say(post.id, text: text, replyTo: replyTo?.author) {
            withAnimation(.spring(duration: 0.3)) { comments = list }
            draft = ""
            replyTo = nil
            withAnimation { proxy.scrollTo("end", anchor: .bottom) }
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
    let comment: Comment
    let me: Int?

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            NavigationLink(value: Route.person(comment.author)) {
                Avatar(path: comment.avatar, name: comment.name, size: 32)
            }
            .buttonStyle(.plain)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(comment.author == me ? "Ты" : comment.name).font(.subheadline.weight(.bold))
                    Text(Format.ago(comment.at)).font(.caption).foregroundStyle(Color.muted)
                }
                Text(comment.text)
                    .font(.subheadline)
                    .foregroundStyle(Color.cream)
                    .textSelection(.enabled)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("comment-\(comment.id)")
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
