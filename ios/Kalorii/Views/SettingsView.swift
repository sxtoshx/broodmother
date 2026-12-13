import SwiftUI

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    @State private var writing = false
    @State private var leaving = false
    @State private var forgetting = false

    static let privacy = URL(string: "https://broodmother.ru/kal/privacy.html")!

    static let rules = "Тарелка попадает в ленту сразу после оценки. Отменить можно 10 секунд, удалить — когда угодно. Граммы правь бесплатно в течение суток, но не позже конца недели. «Пересчитать» спрашивает нейросеть ещё раз и стоит одну оценку, а оценок 10 в день. Реагировать можно только на чужие тарелки, одна реакция от человека — один голос. Блюдо дня, недели и месяца — тарелка с самым большим числом реакций за прошлый день, неделю и месяц. Мэр недели — тот, кто съел больше всех за прошлую неделю. Фото удаляются через 30 дней, калории остаются, фото победителей остаются навсегда. Всё это видят только подписчики канала."

    var body: some View {
        Form {
            Section {
                switch model.pushStatus {
                case .on:
                    if let settings = model.settings {
                        toggle("Победы и мэр недели", "trophy", "push_won", settings.pushWon)
                        if let replies = settings.pushReplies { toggle("Ответы и упоминания", "arrowshape.turn.up.left", "push_replies", replies) }
                        toggle(settings.pushReplies == nil ? "Комментарии и ответы" : "Комментарии к моим тарелкам", "bubble.left", "push_comments", settings.pushComments)
                        if let reactions = settings.pushReactions { toggle("Реакции на мои тарелки", "heart", "push_reactions", reactions) }
                        toggle("Серия под угрозой", "flame", "push_streak", settings.pushStreak)
                    }
                case .denied:
                    Button { openURL(URL(string: UIApplication.openNotificationSettingsURLString)!) } label: {
                        Label("Разрешить в настройках iPhone", systemImage: "bell.slash")
                    }
                default:
                    Button { Task { await model.enablePush() } } label: {
                        Label("Включить уведомления", systemImage: "bell.badge")
                    }
                    .accessibilityIdentifier("enable-push")
                }
            } header: {
                Text("Уведомления")
            } footer: {
                Text("Не больше трёх в день и ничего ночью, до девяти утра. Всё это есть и в колокольчике на главной.")
            }
            if model.healthStatus != .unsupported { health }
            Section {
                if let settings = model.settings {
                    toggle("Не участвовать в рейтингах", "eye.slash", "hide_rank", settings.hideRank)
                    toggle("Скрыть мою статистику", "chart.bar.xaxis", "hide_stats", settings.hideStats)
                    toggle("Скрыть мои калории", "number", "hide_kcal", settings.hideKcal)
                } else {
                    ProgressView()
                }
                NavigationLink(value: Route.blocked) { Label("Заблокированные", systemImage: "hand.raised") }
                    .accessibilityIdentifier("blocked")
            } header: {
                Text("Приватность")
            } footer: {
                Text("Прошлые победы и мэры не меняются, скрытие действует с этой минуты.")
            }
            Section {
                DisclosureGroup {
                    Text(Self.rules).font(.footnote).foregroundStyle(Color.muted)
                } label: {
                    Label("Как это работает", systemImage: "questionmark.circle")
                }
                Button { writing = true } label: { Label("Написать автору", systemImage: "envelope") }
                    .accessibilityIdentifier("contact")
                Link(destination: SettingsView.privacy) { Label("Политика приватности", systemImage: "hand.raised.square") }
            }
            Section {
                Button("Выйти") { leaving = true }
                    .accessibilityIdentifier("sign-out")
                Button("Удалить все мои данные", role: .destructive) { forgetting = true }
                    .accessibilityIdentifier("forget")
            } footer: {
                Text("Удаление стирает твои тарелки, фото, комментарии и настройки. Твои реакции другим остаются без имени.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.canvas)
        .navigationTitle("Настройки")
        .task {
            model.refreshHealth()
            await model.loadSettings()
            await model.refreshPush()
        }
        .sheet(isPresented: $writing) { ContactSheet() }
        .confirmationDialog("Выйти из КАЛорий?", isPresented: $leaving, titleVisibility: .visible) {
            Button("Выйти", role: .destructive) { Task { await model.signOut() } }
        } message: {
            Text("Уведомления на этом телефоне выключатся.")
        }
        .alert("Удалить все данные?", isPresented: $forgetting) {
            Button("Удалить навсегда", role: .destructive) { Task { await model.forget() } }
            Button("Отмена", role: .cancel) {}
        } message: {
            Text("Тарелки, фото, комментарии и настройки сотрутся без возврата.")
        }
    }

    private var health: some View {
        Section {
            Toggle(isOn: Binding(get: { model.healthStatus == .on }, set: { on in
                if on { Task { await model.enableHealth() } } else { model.disableHealth() }
            })) {
                Label("Записывать в Здоровье", systemImage: "heart.text.square")
            }
            .accessibilityIdentifier("toggle-health")
            if model.healthStatus == .denied {
                Label("Разреши запись: Здоровье → Профиль → Приложения → КАЛории.", systemImage: "exclamationmark.triangle")
                    .font(.footnote)
                    .foregroundStyle(Color.cheese)
            }
        } header: {
            Text("Apple Здоровье")
        } footer: {
            Text("Калории, белки, жиры и углеводы твоих тарелок попадут в «Здоровье» по времени еды. Правки граммов, пересчёт и удаление тоже доходят туда. Чужие тарелки и фото туда не попадают.")
        }
    }

    private func toggle(_ title: String, _ symbol: String, _ key: String, _ value: Bool) -> some View {
        Toggle(isOn: Binding(get: { value }, set: { on in Task { await model.setting(key, on) } })) {
            Label(title, systemImage: symbol)
        }
        .accessibilityIdentifier("toggle-\(key)")
    }
}

struct BlockedView: View {
    @Environment(AppModel.self) private var model
    @State private var people: [Someone]?

    var body: some View {
        List {
            if let people {
                if people.isEmpty {
                    Text("Никого. Заблокировать можно из меню тарелки или комментария.").foregroundStyle(Color.muted)
                }
                ForEach(people) { person in
                    HStack(spacing: 12) {
                        Avatar(path: person.avatar, name: person.name, size: 36)
                        Text(person.name)
                        Spacer()
                        Button("Разблокировать") { Task { self.people = await model.unblock(person.id) } }
                            .buttonStyle(.bordered)
                    }
                    .listRowBackground(Color.card)
                }
            } else {
                ProgressView()
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.canvas)
        .navigationTitle("Заблокированные")
        .task { people = await model.blocked() }
    }
}

struct ContactSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    @State private var sending = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Что сломалось или чего не хватает?", text: $text, axis: .vertical)
                        .lineLimit(4...8)
                        .accessibilityIdentifier("contact-field")
                        .onChange(of: text) { if text.count > 500 { text = String(text.prefix(500)) } }
                } footer: {
                    Text("Сообщение придёт автору приложения в Telegram вместе с твоим именем.")
                }
            }
            .navigationTitle("Написать автору")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Отмена") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Отправить") {
                        Task {
                            sending = true
                            if await model.report(text: text.trimmingCharacters(in: .whitespacesAndNewlines)) { dismiss() }
                            sending = false
                        }
                    }
                    .disabled(sending || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .accessibilityIdentifier("contact-send")
                }
            }
        }
        .presentationDetents([.medium])
    }
}
