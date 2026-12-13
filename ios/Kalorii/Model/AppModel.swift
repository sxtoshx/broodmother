import SwiftUI
import UserNotifications
import TelegramLogin

enum Route: Hashable {
    case post(Int)
    case thread(Int, comment: Int)
    case person(Int)
    case board
    case settings
    case blocked
    case inbox

    var meal: Int? {
        switch self {
        case .post(let id), .thread(let id, _): id
        default: nil
        }
    }
}

struct Pending: Equatable {
    let image: UIImage
    let count: Int
}

struct Toast: Identifiable, Equatable {
    enum Action: Equatable { case undoPost(Int) }

    let id = UUID()
    let text: String
    var action: Action?
    var seconds: Double = 3.5

    var actionTitle: String? {
        switch action {
        case .undoPost: "Отменить"
        case nil: nil
        }
    }
}

struct Story: Equatable {
    var person: Int
    var meal: Int
}

enum PushEnvironment {
    static var sandbox: Bool { Bundle.main.path(forResource: "embedded", ofType: "mobileprovision") != nil }
}

enum PushStatus: Equatable { case unknown, off, on, denied }

enum Gate: Equatable {
    case welcome
    case notSubscribed(String)
    case down
    case failed(String)
}

@Observable
final class AppModel {
    static let feedPoll: Duration = .seconds(20)
    static let commentPoll: Duration = .seconds(5)
    static let undoSeconds = 10.0
    static let topSlack: CGFloat = 40
    static let flameFrom = 3
    static let maxComment = 300
    static let maxNote = 200
    static let maxShots = 4

    enum Phase: Equatable { case boot, gate, app }

    var phase: Phase = .boot
    var gate: Gate = .welcome
    var signingIn = false
    var me: Me?
    var posts: [Int: Post] = [:]
    var feed: [Int] = []
    var days: [Millis: Day] = [:]
    var more = false
    var loaded = false
    var loadingMore = false
    var fresh: [Fresh] = []
    var mayor: Mayor?
    var pins: Pins?
    var incoming: [Int] = []
    var atTop = true
    var pending: Pending?
    var unread = 0
    var toast: Toast?
    var path: [Route] = []
    var story: Story?
    var settings: Settings?
    var pushStatus: PushStatus = .unknown
    var seen: Set<Int> = Set(UserDefaults.standard.array(forKey: "kalSeen") as? [Int] ?? [])
    var scrollToTop = 0
    var healthStatus: HealthStatus = .unsupported

    let origin: URL
    let health = Health()
    let telegramRedirect: String
    private var session: String?
    private var telegramReturned = false
    private var pushToken: String?
    private var waitingLink: DeepLink?
    private var homeTurn = 0
    private var unreadTurn = 0
    private var reactTurns: [Int: Int] = [:]

    var api: API { API(origin: origin, session: session) }

    init(defaults: UserDefaults = .standard, bundle: Bundle = .main) {
        var origin = URL(string: bundle.object(forInfoDictionaryKey: "KalOrigin") as? String ?? "") ?? URL(string: "https://broodmother.nouten.ru")!
        telegramRedirect = bundle.object(forInfoDictionaryKey: "KalTelegramRedirect") as? String ?? ""
        session = Keychain.read("session")
        #if DEBUG
        if let custom = defaults.string(forKey: "KalOrigin").flatMap(URL.init(string:)) { origin = custom }
        if defaults.bool(forKey: "KalReset") {
            Keychain.write("session", nil)
            session = nil
            defaults.removeObject(forKey: "kalSeen")
            seen = []
        }
        if let given = defaults.string(forKey: "KalSession") {
            session = given
            Keychain.write("session", given)
        }
        #endif
        self.origin = origin
        healthStatus = health.status
    }

    func url(_ path: String) -> URL? { path.isEmpty ? nil : api.url(path) }

    func start() async {
        guard session != nil else {
            phase = .gate
            return
        }
        await boot()
    }

    func boot() async {
        do {
            let me: Me = try await api.get("/me")
            admit(me)
        } catch let error as APIError where error.status == 401 {
            forgetSession()
        } catch let error as APIError {
            if me == nil {
                gate = .failed(error.message)
                phase = .gate
            } else {
                show(error.message)
            }
        } catch {}
    }

    private func admit(_ me: Me) {
        self.me = me
        health.user = me.id
        healthStatus = health.status
        switch me.eligible {
        case .ok:
            let first = phase != .app
            phase = .app
            if first {
                Task { await refresh() }
                Task { await refreshPush() }
                if let waitingLink { open(waitingLink) }
            }
        case .notSubscribed:
            gate = .notSubscribed(me.name)
            phase = .gate
        case .telegramDown, .notReady:
            gate = .down
            phase = .gate
        }
    }

    func signIn() async {
        guard !signingIn else { return }
        signingIn = true
        do {
            let config: Config = try await api.get("/config")
            TelegramLogin.configure(clientId: config.clientId, redirectUri: telegramRedirect, scopes: ["openid", "profile"])
            TelegramLogin.login { [weak self] result in
                Task { @MainActor in await self?.finishTelegram(result.map(\.idToken)) }
            }
        } catch {
            signingIn = false
            gate = .failed((error as? APIError)?.message ?? "Telegram не подтвердил вход. Попробуй ещё раз.")
        }
    }

    private func finishTelegram(_ result: Result<String, Error>) async {
        defer { signingIn = false }
        do {
            let login: Login = try await api.post("/login", ["id_token": .string(try result.get())])
            accept(login)
        } catch TelegramLoginError.cancelled {
        } catch let error as APIError {
            gate = .failed(error.message)
        } catch {
            gate = .failed("Telegram не подтвердил вход. Попробуй ещё раз.")
        }
    }

    var hasSession: Bool { session != nil }

    func resumed() {
        if phase == .gate, !signingIn, session != nil, case .failed = gate {
            Task { await boot() }
        }
        guard signingIn, phase == .gate else { return }
        telegramReturned = false
        Task {
            try? await Task.sleep(for: .seconds(3))
            if phase == .gate, !telegramReturned { signingIn = false }
        }
    }

    func handle(_ url: URL) {
        telegramReturned = true
        if url.scheme == "kalorii" || url.absoluteString.hasPrefix(telegramRedirect) {
            TelegramLogin.handle(url)
        }
    }

    func review(code: String) async {
        do {
            let login: Login = try await api.post("/login", ["review": .string(code)])
            accept(login)
        } catch let error as APIError {
            gate = .failed(error.message)
        } catch {}
    }

    private func accept(_ login: Login) {
        session = login.session
        Keychain.write("session", login.session)
        admit(login.me)
    }

    func signOut() async {
        disableHealth()
        if let pushToken {
            let _: Done? = try? await api.post("/unapns", ["token": .string(pushToken)])
        }
        forgetSession()
    }

    private func forgetSession() {
        session = nil
        Keychain.write("session", nil)
        health.user = nil
        healthStatus = health.status
        me = nil
        posts = [:]
        feed = []
        days = [:]
        fresh = []
        pins = nil
        mayor = nil
        incoming = []
        unread = 0
        UNUserNotificationCenter.current().setBadgeCount(0)
        loaded = false
        settings = nil
        path = []
        story = nil
        gate = .welcome
        phase = .gate
    }

    func fail(_ error: Error) {
        guard let error = error as? APIError else { return }
        if error.status == 401 {
            forgetSession()
            return
        }
        show(error.message)
        if error.status == 403 { Task { await boot() } }
    }

    func show(_ text: String, action: Toast.Action? = nil, seconds: Double = 3.5) {
        withAnimation(.spring(duration: 0.35)) { toast = Toast(text: text, action: action, seconds: seconds) }
    }

    func perform(_ toast: Toast) {
        self.toast = nil
        if case .undoPost(let id)? = toast.action { Task { await delete(id, undo: true) } }
    }

    func remember(_ list: [Post]) {
        for post in list { posts[post.id] = post }
    }

    func refresh(live: Bool = false) async {
        homeTurn += 1
        let turn = homeTurn, counted = unreadTurn
        do {
            let page: Feed = try await api.get("/feed")
            guard turn == homeTurn else { return }
            absorb(page, live: live, unreadFresh: counted == unreadTurn)
        } catch {
            if !live { fail(error) }
        }
    }

    private func absorb(_ page: Feed, live: Bool, unreadFresh: Bool) {
        remember(page.meals)
        for person in page.fresh ?? [] { remember(person.meals) }
        if let pins = page.pins { remember(Period.allCases.compactMap { pins[$0].meal }) }
        for day in page.days { days[day.start] = day }
        let first = page.meals.map(\.id)
        let oldest = first.last ?? .max
        let older = feed.filter { $0 < oldest && posts[$0] != nil }
        let newest = feed.first ?? 0
        let arrived = live && !atTop ? first.filter { $0 > newest && !feed.contains($0) } : []
        incoming = Array(Set(incoming + arrived).filter { first.contains($0) }).sorted(by: >)
        let next = (first + older).filter { !incoming.contains($0) }
        withAnimation(live ? .spring(duration: 0.4) : nil) { feed = next }
        if older.isEmpty { more = page.more }
        fresh = page.fresh ?? []
        pins = page.pins
        mayor = page.mayor
        if unreadFresh, let count = page.unread { show(unread: count) }
        loaded = true
    }

    private func show(unread count: Int) {
        unread = count
        if pushStatus == .on { UNUserNotificationCenter.current().setBadgeCount(count) }
    }

    func inbox() async throws -> Inbox {
        unreadTurn += 1
        let inbox: Inbox = try await api.get("/inbox")
        show(unread: inbox.unread)
        return inbox
    }

    func read(through at: Millis) async {
        unreadTurn += 1
        guard let result: Unread = try? await api.post("/inbox/seen", ["at": .int(at)]) else { return }
        show(unread: result.unread)
    }

    func showIncoming() {
        withAnimation(.spring(duration: 0.4)) {
            feed = (incoming + feed).sorted(by: >)
            incoming = []
        }
        scrollToTop += 1
    }

    func loadMore() async {
        guard more, !loadingMore, let last = feed.last else { return }
        loadingMore = true
        defer { loadingMore = false }
        do {
            let page: Feed = try await api.get("/feed?before=\(last)")
            remember(page.meals)
            for day in page.days { days[day.start] = day }
            feed += page.meals.map(\.id).filter { !feed.contains($0) }
            more = page.more
        } catch {
            fail(error)
        }
    }

    func live() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: Self.feedPoll)
            guard !Task.isCancelled, phase == .app else { continue }
            await refresh(live: true)
        }
    }

    func post(_ id: Int) async throws -> Post {
        let post: Post = try await api.get("/post?id=\(id)")
        posts[id] = post
        return post
    }

    func open(_ link: DeepLink) {
        guard phase == .app else {
            waitingLink = link
            return
        }
        waitingLink = nil
        story = nil
        switch link {
        case .post(let id): path = [.post(id)]
        case .board: path = [.board]
        case .inbox: path = [.inbox]
        }
    }

    func react(_ id: Int, _ reaction: Reaction?) async {
        guard let before = posts[id], !before.mine else { return }
        var kinds = before.kinds
        if let old = before.reaction { kinds[old.rawValue] = max(0, (kinds[old.rawValue] ?? 1) - 1) }
        if let reaction { kinds[reaction.rawValue, default: 0] += 1 }
        kinds = kinds.filter { $0.value > 0 }
        let likes = before.likes + (reaction == nil ? -1 : 0) + (before.reaction == nil ? 1 : 0)
        posts[id] = before.with(social: Social(likes: max(0, likes), reaction: reaction, kinds: kinds, likers: before.likers))
        reactTurns[id, default: 0] += 1
        let turn = reactTurns[id]
        do {
            let social: Social = try await api.post("/like", ["id": .int(id), "kind": reaction.map { .string($0.rawValue) } ?? .null])
            if turn == reactTurns[id], let current = posts[id] { posts[id] = current.with(social: social) }
        } catch {
            if turn == reactTurns[id] { _ = try? await post(id) }
            fail(error)
        }
    }

    func estimate(_ jpegs: [Data], preview: UIImage) async {
        guard !jpegs.isEmpty else { return }
        toast = nil
        withAnimation(.spring(duration: 0.4)) { pending = Pending(image: preview, count: jpegs.count) }
        scrollToTop += 1
        defer { withAnimation(.spring(duration: 0.4)) { pending = nil } }
        do {
            let pictures = jpegs.map { JSON.string(Photo.dataURL($0)) }
            let result: Estimate = try await api.post("/estimate", jpegs.count == 1 ? ["image": pictures[0]] : ["images": .array(pictures)])
            if let current = me { me = Me(id: current.id, name: current.name, avatar: current.avatar, eligible: current.eligible, left: result.left) }
            guard let post = result.post else {
                show("Еды не нашёл. Участковый тоже ничего не нашёл.")
                return
            }
            posts[post.id] = post
            ImageStore.shared.remember(preview, for: api.url(post.photo), pixels: 480)
            withAnimation(.spring(duration: 0.4)) { feed = [post.id] + feed.filter { $0 != post.id } }
            show("Опубликовано: \(Format.kcal(post))", action: .undoPost(post.id), seconds: Self.undoSeconds)
            await health.save([post])
            await refresh()
        } catch {
            fail(error)
        }
    }

    func delete(_ id: Int, undo: Bool = false) async {
        let index = feed.firstIndex(of: id)
        withAnimation(.spring(duration: 0.35)) { feed.removeAll { $0 == id } }
        if path.last?.meal == id { path.removeLast() }
        do {
            let _: Done = try await api.post("/delete", ["id": .int(id)])
            posts[id] = nil
            if undo { show("Отменено") }
            await health.remove(id)
            await refresh()
        } catch {
            if let index { feed.insert(id, at: min(index, feed.count)) }
            fail(error)
        }
    }

    func edit(_ id: Int, parts: [(base: Int, grams: Int)]) async -> Bool {
        do {
            let edited: Edited = try await api.post("/edit", ["id": .int(id), "parts": .array(parts.map { ["base": .int($0.base), "grams": .int($0.grams)] })])
            posts[id] = edited.post
            await health.save([edited.post])
            return true
        } catch {
            fail(error)
            return false
        }
    }

    func fix(_ id: Int, note: String) async -> Bool {
        do {
            let result: Estimate = try await api.post("/fix", ["id": .int(id), "note": .string(note)])
            if let post = result.post {
                posts[id] = post
                await health.save([post])
            }
            if let current = me { me = Me(id: current.id, name: current.name, avatar: current.avatar, eligible: current.eligible, left: result.left) }
            return true
        } catch {
            fail(error)
            return false
        }
    }

    func thread(_ id: Int) async throws -> [Comment] {
        let thread: Thread = try await api.get("/comments?meal=\(id)")
        if let post = posts[id], post.comments != thread.comments.count { posts[id] = post.with(comments: thread.comments.count) }
        return thread.comments
    }

    func say(_ id: Int, text: String, parent: Comment?, mentions: [Int]) async -> [Comment]? {
        do {
            let thread: Thread = try await api.post("/comment", [
                "meal": .int(id), "text": .string(text),
                "parent": parent.map { .int($0.id) } ?? .null, "reply_to": parent.map { .int($0.author) } ?? .null,
                "mentions": .array(mentions.map { .int($0) }),
            ])
            if let post = posts[id] { posts[id] = post.with(comments: thread.comments.count) }
            return thread.comments
        } catch {
            fail(error)
            return nil
        }
    }

    func unsay(_ comment: Int, on id: Int) async -> [Comment]? {
        do {
            let thread: Thread = try await api.post("/uncomment", ["id": .int(comment)])
            if let post = posts[id] { posts[id] = post.with(comments: thread.comments.count) }
            return thread.comments
        } catch {
            fail(error)
            return nil
        }
    }

    func person(_ id: Int) async throws -> Person {
        let person: Person = try await api.get("/person?id=\(id)")
        remember(person.meals)
        return person
    }

    func board() async throws -> Board { try await api.get("/top") }

    func loadSettings() async {
        do { settings = try await api.get("/settings") } catch { fail(error) }
    }

    func setting(_ key: String, _ on: Bool) async {
        settings?.set(key, on)
        do {
            settings = try await api.post("/settings", .object([key: .bool(on)]))
            if key == "hide_kcal" || key == "hide_stats" || key == "hide_rank" { await refresh() }
        } catch {
            fail(error)
            await loadSettings()
        }
    }

    func blocked() async -> [Someone] {
        do { return (try await api.get("/blocked") as Blocked).people } catch { fail(error); return [] }
    }

    func block(_ person: Int, name: String) async {
        do {
            let _: Blocked = try await api.post("/block", ["id": .int(person)])
            path.removeAll { route in route.meal.map { posts[$0]?.author == person } ?? false }
            story = nil
            show("\(name) заблокирован. Его тарелок и комментариев ты больше не увидишь.")
            await refresh()
        } catch {
            fail(error)
        }
    }

    func unblock(_ person: Int) async -> [Someone] {
        do {
            let list: Blocked = try await api.post("/unblock", ["id": .int(person)])
            await refresh()
            return list.people
        } catch {
            fail(error)
            return await blocked()
        }
    }

    func report(meal: Int? = nil, comment: Int? = nil, text: String = "") async -> Bool {
        var body: [String: JSON] = ["text": .string(text)]
        if let meal { body["meal"] = .int(meal) }
        if let comment { body["comment"] = .int(comment) }
        do {
            let _: Done = try await api.post("/report", .object(body))
            show(meal == nil && comment == nil ? "Отправлено. Спасибо!" : "Жалоба отправлена. Посмотрим в течение суток.")
            return true
        } catch {
            fail(error)
            return false
        }
    }

    func forget() async {
        do {
            let _: Done = try await api.post("/forget")
            disableHealth()
            if let pushToken { let _: Done? = try? await api.post("/unapns", ["token": .string(pushToken)]) }
            forgetSession()
        } catch {
            fail(error)
        }
    }

    func markSeen(_ id: Int) {
        guard !seen.contains(id) else { return }
        seen.insert(id)
        UserDefaults.standard.set(Array(seen.sorted().suffix(500)), forKey: "kalSeen")
    }

    func enableHealth() async {
        healthStatus = await health.enable()
        guard healthStatus == .on, let me else { return }
        if let mine = try? await person(me.id) { await health.save(mine.meals) }
    }

    func disableHealth() {
        health.disable()
        healthStatus = health.status
    }

    func refreshHealth() {
        healthStatus = health.status
    }

    func refreshPush() async {
        let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        switch status {
        case .authorized, .provisional, .ephemeral:
            pushStatus = .on
            UIApplication.shared.registerForRemoteNotifications()
        case .denied:
            pushStatus = .denied
        default:
            pushStatus = .off
        }
    }

    func enablePush() async {
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        if granted {
            pushStatus = .on
            UIApplication.shared.registerForRemoteNotifications()
        } else {
            pushStatus = .denied
        }
    }

    func registered(_ token: Data) async {
        let hex = token.map { String(format: "%02x", $0) }.joined()
        pushToken = hex
        guard phase == .app else { return }
        let sandbox = PushEnvironment.sandbox
        let _: Done? = try? await api.post("/apns", ["token": .string(hex), "sandbox": .bool(sandbox)])
    }
}
