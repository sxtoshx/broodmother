import SwiftUI

struct InboxView: View {
    @Environment(AppModel.self) private var model
    @State private var items: [Notice]?
    @State private var failed: String?

    var body: some View {
        List {
            if let items {
                if items.isEmpty {
                    empty
                } else {
                    section("Новые", items.filter(\.unread))
                    section("Раньше", items.filter { !$0.unread })
                }
            } else if let failed {
                ContentUnavailableView("Не открылось", systemImage: "wifi.exclamationmark", description: Text(failed))
                    .listRowBackground(Color.clear)
            } else {
                Section {
                    ForEach(0..<6, id: \.self) { _ in
                        HStack(spacing: 12) {
                            Circle().fill(Color.raised).frame(width: 40, height: 40)
                            VStack(alignment: .leading, spacing: 6) {
                                Capsule().fill(Color.raised).frame(width: 180, height: 12)
                                Capsule().fill(Color.raised).frame(width: 120, height: 10)
                            }
                            Spacer()
                            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.raised).frame(width: 48, height: 48)
                        }
                        .frame(minHeight: 60)
                        .listRowBackground(Color.card)
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.canvas)
        .navigationTitle("Уведомления")
        .navigationBarTitleDisplayMode(.large)
        .task { await load(markRead: true) }
        .refreshable { await load(markRead: true) }
    }

    private var empty: some View {
        VStack(spacing: 12) {
            Image(systemName: "bell.slash")
                .font(.system(size: 40))
                .foregroundStyle(Color.muted)
            Text("Пока тихо. Сюда придут ответы, упоминания, реакции и победы.")
                .multilineTextAlignment(.center)
                .foregroundStyle(Color.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
        .listRowBackground(Color.clear)
        .accessibilityIdentifier("inbox-empty")
    }

    @ViewBuilder
    private func section(_ title: String, _ list: [Notice]) -> some View {
        if !list.isEmpty {
            Section(title) {
                ForEach(list) { notice in
                    NavigationLink(value: route(notice)) { NoticeRow(notice: notice) }
                        .listRowBackground(notice.unread ? Color.accentColor.opacity(0.12) : Color.card)
                        .accessibilityIdentifier("notice-\(notice.id)")
                }
            }
        }
    }

    private func route(_ notice: Notice) -> Route {
        switch notice.kind {
        case .reply, .mention, .comment:
            if let meal = notice.meal, let comment = notice.comment { return .thread(meal, comment: comment) }
        case .reaction, .won:
            if let meal = notice.meal { return .post(meal) }
        case .mayor, .other:
            break
        }
        return .board
    }

    private func load(markRead: Bool) async {
        do {
            let inbox = try await model.inbox()
            withAnimation(.easeOut(duration: 0.2)) { items = inbox.items }
            failed = nil
            if markRead, inbox.unread > 0, let newest = inbox.items.first?.at { await model.read(through: newest) }
        } catch {
            if items == nil { failed = (error as? APIError)?.message ?? "Попробуй ещё раз." }
            model.fail(error)
        }
    }
}

struct NoticeRow: View {
    @Environment(AppModel.self) private var model
    let notice: Notice

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            face
            VStack(alignment: .leading, spacing: 3) {
                headline
                    .font(.subheadline)
                    .foregroundStyle(Color.cream)
                    .fixedSize(horizontal: false, vertical: true)
                if let text = notice.text, !text.isEmpty {
                    Text(text)
                        .font(.subheadline)
                        .foregroundStyle(Color.muted)
                        .lineLimit(2)
                } else if let reaction = notice.reaction {
                    Text(reaction.emoji).font(.title3)
                }
                Text(Format.ago(notice.at)).font(.caption).foregroundStyle(Color.muted)
            }
            Spacer(minLength: 0)
            if let photo = notice.photo {
                RemoteImage(url: model.url(photo), pixels: 150)
                    .frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }

    private var headline: Text {
        let caption = Text(Format.notice(notice))
        guard let name = notice.name, notice.kind != .won, notice.kind != .mayor else { return caption.bold() }
        return Text("\(Text(name).bold()) · \(caption)")
    }

    @ViewBuilder
    private var face: some View {
        switch notice.kind {
        case .won, .mayor:
            Image(systemName: notice.kind == .mayor ? "crown.fill" : "trophy.fill")
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(Color.cheese)
                .frame(width: 40, height: 40)
                .background(Color.cheese.opacity(0.18), in: Circle())
        default:
            Avatar(path: notice.avatar ?? "", name: notice.name ?? "?", size: 40)
                .overlay(alignment: .bottomTrailing) {
                    Image(systemName: symbol)
                        .font(.system(size: 9, weight: .heavy))
                        .foregroundStyle(.white)
                        .frame(width: 18, height: 18)
                        .background(Color.accentColor, in: Circle())
                        .overlay(Circle().strokeBorder(Color.card, lineWidth: 2))
                        .offset(x: 3, y: 3)
                }
        }
    }

    private var symbol: String {
        switch notice.kind {
        case .reply: "arrowshape.turn.up.left.fill"
        case .mention: "at"
        case .reaction: "heart.fill"
        default: "bubble.left.fill"
        }
    }
}
