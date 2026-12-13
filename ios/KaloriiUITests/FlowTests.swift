import XCTest

@MainActor
final class FlowTests: XCTestCase {
    static let origin = ProcessInfo.processInfo.environment["KAL_ORIGIN"] ?? "http://127.0.0.1:8790"
    static let reviewCode = "7351-2026-0412-8890"
    static let wait: TimeInterval = 15

    override func setUp() async throws {
        continueAfterFailure = false
    }

    private func call(_ path: String, session: String? = nil, body: [String: Any]? = nil) async throws -> Any {
        var request = URLRequest(url: URL(string: Self.origin + path)!)
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        if let session { request.setValue("Session \(session)", forHTTPHeaderField: "authorization") }
        if let body {
            request.httpMethod = "POST"
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, _) = try await URLSession.shared.data(for: request)
        return try JSONSerialization.jsonObject(with: data)
    }

    private func session(_ id: Int, _ name: String) async throws -> String {
        let login = try await call("/api/food/login", body: ["id_token": "dev:\(id):\(name)"]) as? [String: Any]
        return try XCTUnwrap(login?["session"] as? String)
    }

    private func posts(by author: Int, session: String) async throws -> [Int] {
        let feed = try await call("/api/food/feed", session: session) as? [String: Any]
        let meals = feed?["meals"] as? [[String: Any]] ?? []
        return meals.filter { $0["author"] as? Int == author }.compactMap { $0["id"] as? Int }
    }

    private func launch(_ session: String?) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-KalOrigin", Self.origin, "-KalReset", "YES"] + (session.map { ["-KalSession", $0] } ?? [])
        app.launch()
        return app
    }

    private func shot(_ name: String) {
        let screenshot = XCUIScreen.main.screenshot()
        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        if let folder = ProcessInfo.processInfo.environment["KAL_SHOTS"] {
            try? screenshot.pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("\(name).png"))
        }
    }

    private func text(_ app: XCUIApplication, containing part: String) -> XCUIElement {
        app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", part)).firstMatch
    }

    private func assertSquareAndOnScreen(_ element: XCUIElement, in app: XCUIApplication, file: StaticString = #filePath, line: UInt = #line) {
        let frame = element.frame, screen = app.windows.firstMatch.frame
        XCTAssertEqual(frame.width, frame.height, accuracy: 1, "\(element.identifier) is \(frame.size), not square", file: file, line: line)
        XCTAssertGreaterThanOrEqual(frame.minX, screen.minX - 0.5, "\(element.identifier) starts off screen", file: file, line: line)
        XCTAssertLessThanOrEqual(frame.maxX, screen.maxX + 0.5, "\(element.identifier) ends off screen", file: file, line: line)
    }

    func testPhotosOfAnyShapeStayInsideTheirSquares() async throws {
        let eve = try await session(303, "Ева")
        let ids = try await posts(by: 101, session: eve) + posts(by: 202, session: eve)
        let app = launch(eve)
        let first = app.buttons["tile-\(ids.max() ?? 0)"]
        XCTAssertTrue(first.waitForExistence(timeout: Self.wait))
        for id in ids where app.buttons["tile-\(id)"].exists {
            assertSquareAndOnScreen(app.buttons["tile-\(id)"], in: app)
            let picture = app.buttons["tile-\(id)"].images.firstMatch
            if picture.exists { assertSquareAndOnScreen(picture, in: app) }
        }
        for period in ["day"] where app.buttons["pin-\(period)"].exists {
            XCTAssertLessThanOrEqual(app.buttons["pin-\(period)"].frame.maxX, app.windows.firstMatch.frame.maxX)
        }
        first.tap()
        let photo = app.descendants(matching: .any)["photo"]
        XCTAssertTrue(photo.waitForExistence(timeout: Self.wait))
        assertSquareAndOnScreen(photo, in: app)
        let picture = photo.images.firstMatch.exists ? photo.images.firstMatch : photo
        assertSquareAndOnScreen(picture, in: app)
        XCTAssertLessThanOrEqual(app.staticTexts["kcal"].frame.maxX, app.windows.firstMatch.frame.maxX)
        XCTAssertGreaterThanOrEqual(app.staticTexts["kcal"].frame.minX, 0)
        shot("11-shapes")
    }

    private func eventually(_ check: () async throws -> Bool) async throws {
        for _ in 0..<30 {
            if try await check() { return }
            try await Task.sleep(for: .milliseconds(300))
        }
        XCTFail("condition never became true")
    }

    func testSignInScreenThenReviewerCodeOpensTheFeed() async throws {
        let app = launch(nil)
        XCTAssertTrue(app.buttons["login"].waitForExistence(timeout: Self.wait))
        XCTAssertTrue((app.staticTexts["gate-message"].label).contains("подписчиков"))
        shot("01-gate")
        app.otherElements["wordmark"].press(forDuration: 1.6)
        let field = app.secureTextFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: Self.wait))
        field.typeText(Self.reviewCode)
        app.alerts.buttons["Войти"].tap()
        XCTAssertTrue(app.buttons["camera"].waitForExistence(timeout: Self.wait))
        XCTAssertTrue(app.buttons["story-101"].waitForExistence(timeout: Self.wait))
        shot("02-home")
    }

    func testSomeoneOutsideTheChannelSeesTheGate() async throws {
        let app = launch(try await session(404, "Дима"))
        let message = app.staticTexts["gate-message"]
        XCTAssertTrue(message.waitForExistence(timeout: Self.wait))
        XCTAssertTrue(message.label.contains("не подписан"))
        XCTAssertTrue(app.buttons["Проверить ещё раз"].exists)
        shot("03-not-subscribed")
    }

    func testReactingAndCommentingReachTheServer() async throws {
        let eve = try await session(303, "Ева")
        let annPosts = try await posts(by: 101, session: eve)
        let target = try XCTUnwrap(annPosts.first)
        _ = try await call("/api/food/like", session: eve, body: ["id": target, "kind": NSNull()])
        let app = launch(eve)
        let tile = app.buttons["tile-\(target)"]
        XCTAssertTrue(tile.waitForExistence(timeout: Self.wait))
        tile.tap()
        XCTAssertTrue(app.buttons["reaction-fire"].waitForExistence(timeout: Self.wait))
        XCTAssertTrue(app.otherElements["joke"].exists || text(app, containing: "Пельмени").exists || text(app, containing: "ккал").exists)
        app.buttons["reaction-fire"].tap()
        try await eventually {
            let post = try await call("/api/food/post?id=\(target)", session: eve) as? [String: Any]
            return post?["reaction"] as? String == "fire"
        }
        let field = app.textFields["comment-field"].exists ? app.textFields["comment-field"] : app.textViews["comment-field"]
        field.tap()
        field.typeText("Тест из айфона")
        app.buttons["comment-send"].tap()
        XCTAssertTrue(text(app, containing: "Тест из айфона").waitForExistence(timeout: Self.wait))
        try await eventually {
            let thread = try await call("/api/food/comments?meal=\(target)", session: eve) as? [String: Any]
            return (thread?["comments"] as? [[String: Any]] ?? []).contains { $0["text"] as? String == "Тест из айфона" }
        }
        shot("04-post")
    }

    func testStoriesOpenLikeOnDoubleTapAndClose() async throws {
        let liza = try await session(606, "Лиза")
        let annPosts = try await posts(by: 101, session: liza)
        for id in annPosts { _ = try await call("/api/food/like", session: liza, body: ["id": id, "kind": NSNull()]) }
        let app = launch(liza)
        let ring = app.buttons["story-101"]
        XCTAssertTrue(ring.waitForExistence(timeout: Self.wait))
        ring.tap()
        XCTAssertTrue(app.buttons["story-close"].waitForExistence(timeout: Self.wait))
        let first = text(app, containing: "Гречка")
        XCTAssertTrue(first.exists)
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.5)).doubleTap()
        XCTAssertTrue(first.exists, "a double tap must like the plate, not skip past it")
        try await eventually {
            var hearts = 0
            for id in annPosts {
                let post = try await self.call("/api/food/post?id=\(id)", session: liza) as? [String: Any]
                if post?["reaction"] as? String == "heart" { hearts += 1 }
            }
            return hearts == 1
        }
        shot("05-story")
        app.buttons["story-close"].tap()
        XCTAssertTrue(app.buttons["camera"].waitForExistence(timeout: Self.wait))
    }

    func testPhotoFromLibraryIsPublishedAndCanBeUndone() async throws {
        let liza = try await session(606, "Лиза")
        let app = launch(liza)
        let camera = app.buttons["camera"]
        XCTAssertTrue(camera.waitForExistence(timeout: Self.wait))
        camera.tap()
        let library = app.buttons["Выбрать из фото"]
        XCTAssertTrue(library.waitForExistence(timeout: Self.wait))
        library.tap()
        let photo = app.images.matching(identifier: "PXGGridLayout-Info").firstMatch
        XCTAssertTrue(photo.waitForExistence(timeout: Self.wait))
        photo.tap()
        XCTAssertTrue(text(app, containing: "Опубликовано").waitForExistence(timeout: 30))
        shot("06-published")
        try await eventually { try await self.posts(by: 606, session: liza).count == 1 }
        app.buttons["toast-action"].tap()
        XCTAssertTrue(text(app, containing: "Отменено").waitForExistence(timeout: Self.wait))
        try await eventually { try await self.posts(by: 606, session: liza).isEmpty }
    }

    func testMainButtonOpensTheCameraAndCancelReturnsToTheFeed() async throws {
        let app = launch(try await session(707, "Кира"))
        let camera = app.buttons["camera"]
        XCTAssertTrue(camera.waitForExistence(timeout: Self.wait))
        camera.tap()
        let shoot = app.buttons["Снять тарелку"]
        XCTAssertTrue(shoot.waitForExistence(timeout: Self.wait))
        shoot.tap()
        XCTAssertTrue(app.buttons["PhotoCapture"].waitForExistence(timeout: Self.wait))
        shot("06b-camera")
        app.buttons["DismissButton"].tap()
        XCTAssertTrue(camera.waitForExistence(timeout: Self.wait))
        XCTAssertFalse(app.buttons["PhotoCapture"].exists)
    }

    func testReportReachesTheAuthorAndBlockingHidesThePerson() async throws {
        let gosha = try await session(505, "Гоша")
        let bobPosts = try await posts(by: 202, session: gosha)
        let target = try XCTUnwrap(bobPosts.first)
        let app = launch(gosha)
        let tile = app.buttons["tile-\(target)"]
        XCTAssertTrue(tile.waitForExistence(timeout: Self.wait))
        tile.tap()
        let menu = app.buttons["post-menu"]
        XCTAssertTrue(menu.waitForExistence(timeout: Self.wait))
        menu.tap()
        app.buttons["Пожаловаться"].tap()
        app.buttons["Спам"].tap()
        XCTAssertTrue(text(app, containing: "Жалоба отправлена").waitForExistence(timeout: Self.wait))
        try await eventually {
            let told = try await call("/e2e/told") as? [String] ?? []
            return told.contains { $0.contains("Гоша") && $0.contains("Спам") }
        }
        menu.tap()
        app.buttons["Заблокировать Боб"].tap()
        app.buttons["Заблокировать"].firstMatch.tap()
        try await eventually { try await self.posts(by: 202, session: gosha).isEmpty }
        XCTAssertTrue(app.buttons["camera"].waitForExistence(timeout: Self.wait))
        try await eventually { !app.buttons["tile-\(target)"].exists }
        shot("07-blocked")
        _ = try await call("/api/food/unblock", session: gosha, body: ["id": 202])
    }

    private func comments(_ meal: Int, session: String) async throws -> [[String: Any]] {
        let thread = try await call("/api/food/comments?meal=\(meal)", session: session) as? [String: Any]
        return thread?["comments"] as? [[String: Any]] ?? []
    }

    private func field(_ app: XCUIApplication) -> XCUIElement {
        app.textFields["comment-field"].exists ? app.textFields["comment-field"] : app.textViews["comment-field"]
    }

    func testRepliesHangUnderTheirCommentAndAtSuggestsPeople() async throws {
        let eve = try await session(303, "Ева")
        var target = 0, root = 0
        for id in try await posts(by: 101, session: eve) {
            if let first = try await comments(id, session: eve).first(where: { $0["author"] as? Int == 202 }) {
                target = id
                root = first["id"] as? Int ?? 0
            }
        }
        XCTAssertGreaterThan(root, 0)
        let app = launch(eve)
        let tile = app.buttons["tile-\(target)"]
        XCTAssertTrue(tile.waitForExistence(timeout: Self.wait))
        tile.tap()
        XCTAssertTrue(text(app, containing: "а мне нравится").waitForExistence(timeout: Self.wait))
        XCTAssertFalse(app.staticTexts["Ты"].exists)
        let reply = app.buttons["reply-\(root)"]
        XCTAssertTrue(reply.waitForExistence(timeout: Self.wait))
        reply.tap()
        XCTAssertTrue(app.otherElements["replying"].waitForExistence(timeout: Self.wait) || text(app, containing: "Ответ Боб").exists)
        field(app).typeText("согласна")
        app.buttons["comment-send"].tap()
        try await eventually {
            let sent = try await self.comments(target, session: eve).first { ($0["text"] as? String)?.hasSuffix("согласна") == true }
            return sent?["parent"] as? Int == root && sent?["reply_to_name"] as? String == "Боб"
        }
        field(app).tap()
        field(app).typeText("@Ан")
        let suggestion = app.buttons["mention-101"]
        XCTAssertTrue(suggestion.waitForExistence(timeout: Self.wait))
        shot("12-mention")
        suggestion.tap()
        field(app).typeText("кексик")
        app.buttons["comment-send"].tap()
        try await eventually {
            let sent = try await self.comments(target, session: eve).first { ($0["text"] as? String)?.hasSuffix("@Аня кексик") == true }
            return (sent?["mentions"] as? [[String: Any]])?.first?["id"] as? Int == 101
        }
        field(app).tap()
        field(app).typeText("@Боб пончик")
        app.buttons["comment-send"].tap()
        try await eventually {
            let sent = try await self.comments(target, session: eve).first { ($0["text"] as? String) == "@Боб пончик" }
            return (sent?["mentions"] as? [[String: Any]])?.first?["id"] as? Int == 202
        }
        shot("13-thread")
    }

    func testInboxListsResponsesAndClearsTheBadge() async throws {
        let ann = try await session(101, "Аня")
        let app = launch(ann)
        let bell = app.buttons["inbox"]
        XCTAssertTrue(bell.waitForExistence(timeout: Self.wait))
        try await eventually { bell.label.contains("новых") }
        shot("14-bell")
        bell.tap()
        XCTAssertTrue(app.navigationBars["Уведомления"].waitForExistence(timeout: Self.wait))
        XCTAssertTrue(text(app, containing: "упоминание").waitForExistence(timeout: Self.wait))
        XCTAssertTrue(text(app, containing: "реакция на").exists)
        shot("15-inbox")
        try await eventually {
            let inbox = try await self.call("/api/food/inbox", session: ann) as? [String: Any]
            return inbox?["unread"] as? Int == 0
        }
        text(app, containing: "упоминание").tap()
        XCTAssertTrue(text(app, containing: "попробуй, это лучше").waitForExistence(timeout: Self.wait))
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(bell.waitForExistence(timeout: Self.wait))
        XCTAssertFalse(bell.label.contains("новых"))
    }

    func testSeveralPhotosBecomeOnePlateYouCanSwipe() async throws {
        let kira = try await session(707, "Кира")
        let app = launch(kira)
        let camera = app.buttons["camera"]
        XCTAssertTrue(camera.waitForExistence(timeout: Self.wait))
        camera.tap()
        let several = app.buttons["Несколько блюд"]
        XCTAssertTrue(several.waitForExistence(timeout: Self.wait))
        several.tap()
        let cells = app.images.matching(identifier: "PXGGridLayout-Info")
        XCTAssertTrue(cells.firstMatch.waitForExistence(timeout: Self.wait))
        cells.element(boundBy: 2).tap()
        cells.element(boundBy: 3).tap()
        shot("16-picker")
        let add = app.buttons.matching(NSPredicate(format: "label IN %@ OR identifier IN %@", ["Добавить", "Add", "Готово", "Done"], ["Add", "Done"])).firstMatch
        XCTAssertTrue(add.waitForExistence(timeout: Self.wait))
        add.tap()
        XCTAssertTrue(text(app, containing: "Опубликовано").waitForExistence(timeout: 30))
        var mine = 0
        try await eventually {
            let feed = try await self.call("/api/food/feed", session: kira) as? [String: Any]
            let post = (feed?["meals"] as? [[String: Any]] ?? []).first { $0["author"] as? Int == 707 }
            mine = post?["id"] as? Int ?? 0
            return (post?["photos"] as? [String])?.count == 2
        }
        let tile = app.buttons["tile-\(mine)"]
        XCTAssertTrue(tile.waitForExistence(timeout: Self.wait))
        tile.tap()
        let photo = app.descendants(matching: .any)["photo"]
        XCTAssertTrue(photo.waitForExistence(timeout: Self.wait))
        let page = app.staticTexts["page"]
        XCTAssertTrue(page.waitForExistence(timeout: Self.wait))
        XCTAssertEqual(page.label, "Фото 1 из 2")
        photo.swipeLeft()
        try await eventually { page.label == "Фото 2 из 2" }
        assertSquareAndOnScreen(photo, in: app)
        shot("17-swipe")
    }

    func testProfileSettingsContactAndBoard() async throws {
        let ann = try await session(101, "Аня")
        let app = launch(ann)
        let me = app.buttons["me"]
        XCTAssertTrue(me.waitForExistence(timeout: Self.wait))
        me.tap()
        XCTAssertTrue(app.otherElements["week-chart"].waitForExistence(timeout: Self.wait) || app.images["week-chart"].exists || text(app, containing: "Неделя").exists)
        XCTAssertTrue(text(app, containing: "подряд").waitForExistence(timeout: Self.wait))
        shot("08-profile")
        app.buttons["settings"].tap()
        let hide = app.switches["toggle-hide_kcal"]
        XCTAssertTrue(hide.waitForExistence(timeout: Self.wait))
        shot("09-settings")
        hide.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
        try await eventually {
            let settings = try await call("/api/food/settings", session: ann) as? [String: Any]
            return settings?["hide_kcal"] as? Bool == true
        }
        hide.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
        try await eventually {
            let settings = try await call("/api/food/settings", session: ann) as? [String: Any]
            return settings?["hide_kcal"] as? Bool == false
        }
        app.buttons["contact"].tap()
        let field = app.textFields["contact-field"].exists ? app.textFields["contact-field"] : app.textViews["contact-field"]
        XCTAssertTrue(field.waitForExistence(timeout: Self.wait))
        field.tap()
        field.typeText("Добавьте тёмную тему")
        app.buttons["contact-send"].tap()
        XCTAssertTrue(text(app, containing: "Отправлено").waitForExistence(timeout: Self.wait))
        try await eventually {
            let told = try await call("/e2e/told") as? [String] ?? []
            return told.contains { $0.contains("Аня") && $0.contains("тёмную тему") }
        }
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.buttons["board"].tap()
        XCTAssertTrue(app.navigationBars["Обжоры"].waitForExistence(timeout: Self.wait))
        XCTAssertTrue(text(app, containing: "ккал").waitForExistence(timeout: Self.wait))
        XCTAssertTrue(text(app, containing: "Аня").exists)
        XCTAssertFalse(app.staticTexts["Ты"].exists)
        shot("10-board")
    }
}
