import SwiftUI
import Charts

struct PersonView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.zoom) private var zoom
    let id: Int

    @State private var person: Person?
    @State private var failed: String?
    @State private var badge: Badge?
    @State private var blocking = false

    private static let weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                if let person {
                    if person.blocked == true {
                        blockedNote(person)
                    } else {
                        stats(person)
                        if let chart = person.chart { week(chart) }
                        if let badges = person.badges, !badges.isEmpty { badgeRow(badges) }
                        grid(person)
                    }
                } else if let failed {
                    ContentUnavailableView("Не открылось", systemImage: "wifi.exclamationmark", description: Text(failed))
                } else {
                    Ghost(corner: 20).frame(height: 96).padding(.horizontal, 16)
                    Grid3 { ForEach(0..<6, id: \.self) { _ in Ghost().aspectRatio(1, contentMode: .fit) } }.padding(.horizontal, 4)
                }
            }
            .padding(.bottom, 32)
        }
        .background(Color.canvas)
        .navigationTitle(person?.me == true ? "Моё досье" : person?.name ?? "")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if person?.me == true {
                ToolbarItem(placement: .topBarTrailing) {
                    NavigationLink(value: Route.settings) { Image(systemName: "gearshape") }
                        .accessibilityLabel("Настройки")
                        .accessibilityIdentifier("settings")
                }
            } else if let person, person.blocked != true {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button(role: .destructive) { blocking = true } label: { Label("Заблокировать", systemImage: "hand.raised") }
                    } label: { Image(systemName: "ellipsis.circle") }
                    .accessibilityIdentifier("person-menu")
                }
            }
        }
        .task(id: id) { await load() }
        .refreshable { await load() }
        .alert(badge?.title ?? "", isPresented: Binding(get: { badge != nil }, set: { if !$0 { badge = nil } }), presenting: badge) { _ in
            Button("Понятно") {}
        } message: { badge in
            Text(badge.why + (badge.count.map { " Уже \($0) \(Format.plural($0, "раз", "раза", "раз"))." } ?? ""))
        }
        .confirmationDialog("Заблокировать \(person?.name ?? "")?", isPresented: $blocking, titleVisibility: .visible) {
            Button("Заблокировать", role: .destructive) {
                Task {
                    await model.block(id, name: person?.name ?? "")
                    await load()
                }
            }
        } message: {
            Text("Ты перестанешь видеть его тарелки и комментарии.")
        }
    }

    private func load() async {
        do {
            person = try await model.person(id)
            failed = nil
        } catch {
            if person == nil { failed = (error as? APIError)?.message ?? "Попробуй ещё раз." }
            model.fail(error)
        }
    }

    private var header: some View {
        HStack(spacing: 14) {
            Avatar(path: person?.avatar ?? "", name: person?.name ?? "", size: 72)
                .overlay(alignment: .top) {
                    if person?.mayor == true {
                        Image(systemName: "crown.fill")
                            .font(.system(size: 20))
                            .foregroundStyle(Color.cheese)
                            .offset(y: -18)
                    }
                }
            VStack(alignment: .leading, spacing: 4) {
                Text(person?.name ?? " ")
                    .font(.title2.weight(.heavy))
                Text(status)
                    .font(.subheadline)
                    .foregroundStyle(Color.muted)
                if let streak = person?.streak, streak.now > 0 {
                    Label("\(Format.days(streak.now)) подряд", systemImage: "flame.fill")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(Color.accentColor)
                        .accessibilityIdentifier("streak")
                }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16)
        .padding(.top, 12)
        .frame(minHeight: 100)
    }

    private var status: String {
        guard let person else { return " " }
        let role = person.mayor ? "Мэр недели" : "Обжора"
        guard let last = person.last else { return role }
        return "\(role), ел \(Format.when(last))"
    }

    private func stats(_ person: Person) -> some View {
        HStack(spacing: 8) {
            card(person.week.kcal.map { Format.number($0) } ?? "—", "ккал за неделю")
            card(person.week.place.map { "\($0)" } ?? "—", "место в неделе")
            card(Format.number(person.total), Format.plural(person.total, "тарелка", "тарелки", "тарелок"))
        }
        .padding(.horizontal, 12)
    }

    private func card(_ value: String, _ caption: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(.title3.weight(.heavy)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            Text(caption).font(.caption).foregroundStyle(Color.muted).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func week(_ chart: [Int?]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Неделя").font(.headline)
                Spacer()
                if let favorite = person?.favorite {
                    Label("Любимое: \(favorite.name)", systemImage: "heart.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(Color.cheese)
                }
            }
            Chart {
                ForEach(Array(chart.enumerated()), id: \.offset) { index, value in
                    BarMark(x: .value("День", Self.weekdays[index % 7]), y: .value("ккал", value ?? 0))
                        .foregroundStyle(value == nil ? AnyShapeStyle(Color.raised) : AnyShapeStyle(LinearGradient(colors: [.cheese, .accentColor], startPoint: .top, endPoint: .bottom)))
                        .clipShape(RoundedRectangle(cornerRadius: 6, style: .continuous))
                }
            }
            .chartYAxis { AxisMarks(position: .leading) { _ in AxisGridLine().foregroundStyle(Color.line); AxisValueLabel() } }
            .frame(height: 140)
            .accessibilityIdentifier("week-chart")
        }
        .padding(14)
        .background(Color.card, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .padding(.horizontal, 12)
    }

    private func badgeRow(_ badges: [Badge]) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(badges) { badge in
                    Button { self.badge = badge } label: {
                        Label(badge.count.map { "\(badge.title) ×\($0)" } ?? badge.title, systemImage: badge.symbol)
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(Color.card, in: Capsule())
                            .overlay(Capsule().strokeBorder(Color.cheese.opacity(0.4)))
                            .foregroundStyle(Color.cheese)
                    }
                    .buttonStyle(Squish())
                }
            }
            .padding(.horizontal, 12)
        }
        .scrollIndicators(.hidden)
    }

    private func grid(_ person: Person) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(person.meals.isEmpty ? "Тарелок пока нет" : "Тарелки").font(.headline).padding(.horizontal, 16)
            Grid3 {
                ForEach(person.meals) { meal in
                    NavigationLink(value: Route.post(meal.id)) {
                        Tile(post: model.posts[meal.id] ?? meal).zoomSource(meal.id, zoom)
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 4)
        }
    }

    private func blockedNote(_ person: Person) -> some View {
        VStack(spacing: 12) {
            Image(systemName: "hand.raised.fill").font(.largeTitle).foregroundStyle(Color.muted)
            Text("Ты заблокировал \(person.name). Его тарелки и комментарии скрыты.")
                .multilineTextAlignment(.center)
                .foregroundStyle(Color.muted)
            Button("Разблокировать") {
                Task {
                    _ = await model.unblock(person.id)
                    await load()
                }
            }
            .buttonStyle(.bordered)
        }
        .frame(maxWidth: .infinity)
        .padding(24)
    }
}

struct BoardView: View {
    @Environment(AppModel.self) private var model
    @State private var board: Board?
    @State private var allTime = false

    var body: some View {
        List {
            Section {
                Picker("Период", selection: $allTime) {
                    Text("Эта неделя").tag(false)
                    Text("Всё время").tag(true)
                }
                .pickerStyle(.segmented)
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())
            }
            if let mayor = board?.mayor, !allTime {
                Section {
                    NavigationLink(value: Route.person(mayor.id)) {
                        HStack(spacing: 12) {
                            Avatar(path: mayor.avatar, name: mayor.name, size: 40)
                            VStack(alignment: .leading) {
                                Text("Мэр недели: \(mayor.name)").font(.headline)
                                Text("Съел больше всех за прошлую неделю").font(.caption).foregroundStyle(Color.muted)
                            }
                        }
                    }
                }
                .listRowBackground(Color.card)
            }
            Section {
                if let rows = board.map({ allTime ? $0.all : $0.week }) {
                    if rows.isEmpty {
                        Text("На этой неделе ещё никто не ел. Будь первым.").foregroundStyle(Color.muted)
                    }
                    ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                        NavigationLink(value: Route.person(row.id)) {
                            HStack(spacing: 12) {
                                Text("\(index + 1)")
                                    .font(.headline.monospacedDigit())
                                    .foregroundStyle(index == 0 ? Color.cheese : Color.muted)
                                    .frame(width: 26)
                                Avatar(path: row.avatar, name: row.name, size: 36)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(row.me ? "Ты" : row.name).font(.body.weight(row.me ? .heavy : .semibold))
                                    Text(Format.plates(row.photos)).font(.caption).foregroundStyle(Color.muted)
                                }
                                Spacer()
                                Text(row.kcal.map { "\(Format.number($0)) ккал" } ?? "скрыто")
                                    .font(.subheadline.weight(.bold))
                                    .monospacedDigit()
                                    .foregroundStyle(row.kcal == nil ? Color.muted : Color.cream)
                            }
                        }
                        .listRowBackground(row.me ? Color.accentColor.opacity(0.16) : Color.card)
                    }
                } else {
                    ForEach(0..<5, id: \.self) { _ in Ghost().frame(height: 36).listRowBackground(Color.card) }
                }
            } footer: {
                Text("Считаем калории по середине диапазона каждой тарелки. Неделя — с понедельника.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.canvas)
        .navigationTitle("Обжоры")
        .navigationBarTitleDisplayMode(.large)
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        do { board = try await model.board() } catch { model.fail(error) }
    }
}
