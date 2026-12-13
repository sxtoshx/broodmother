import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ZStack {
            Color.canvas.ignoresSafeArea()
            switch model.phase {
            case .boot:
                Wordmark(size: 44)
            case .gate:
                GateView()
                    .transition(.opacity)
            case .app:
                HomeView()
                    .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.25), value: model.phase)
        .preferredColorScheme(.dark)
        .task { await model.start() }
    }
}

struct GateView: View {
    @Environment(AppModel.self) private var model
    @State private var asking = false
    @State private var code = ""

    var body: some View {
        VStack(spacing: 28) {
            Spacer()
            Wordmark(size: 56)
                .onLongPressGesture(minimumDuration: 1.2) { asking = true }
                .accessibilityIdentifier("wordmark")
                .accessibilityAction(named: "Войти по коду") { asking = true }
            Text(message)
                .font(.body)
                .foregroundStyle(Color.muted)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)
                .accessibilityIdentifier("gate-message")
            Spacer()
            VStack(spacing: 12) {
                switch model.gate {
                case .failed where model.hasSession, .notSubscribed, .down:
                    Button { Task { await model.boot() } } label: {
                        Label("Проверить ещё раз", systemImage: "arrow.clockwise").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                    Button("Выйти") { Task { await model.signOut() } }
                        .foregroundStyle(Color.muted)
                case .welcome, .failed:
                    Button { Task { await model.signIn() } } label: {
                        HStack {
                            if model.signingIn { ProgressView().tint(.white) } else { Image(systemName: "paperplane.fill") }
                            Text("Войти через Telegram")
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                    .disabled(model.signingIn)
                    .accessibilityIdentifier("login")
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 24)
        }
        .alert("Вход по коду", isPresented: $asking) {
            SecureField("Код", text: $code)
                .keyboardType(.asciiCapable)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .accessibilityIdentifier("review-code")
            Button("Войти") { Task { await model.review(code: code.trimmingCharacters(in: .whitespaces)) } }
            Button("Отмена", role: .cancel) {}
        } message: {
            Text("Для проверки приложения Apple.")
        }
    }

    private var message: String {
        switch model.gate {
        case .welcome:
            "Сфоткай еду — нейросеть прикинет калории. Лента, истории и обжоры только для подписчиков нашего канала в Telegram. Войди через Telegram, и мы проверим подписку."
        case .notSubscribed(let name):
            "Ты вошёл как \(name.isEmpty ? "кто-то" : name), но не подписан на наш канал в Telegram. Подпишись и нажми «Проверить ещё раз»."
        case .down:
            "Telegram не ответил, подписку проверить не вышло. Попробуй через минуту."
        case .failed(let text):
            text
        }
    }
}
