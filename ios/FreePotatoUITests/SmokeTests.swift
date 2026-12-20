import XCTest

final class SmokeTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launch()
    }

    func testBrowseFlow() throws {
        let firstPost = app.staticTexts["日丰产品 FAQ"]
        XCTAssertTrue(firstPost.waitForExistence(timeout: 30), "首页列表未加载")
        attach(name: "01-home")

        firstPost.tap()
        let webText = app.webViews.staticTexts.element(boundBy: 0)
        XCTAssertTrue(webText.waitForExistence(timeout: 25), "文章页未渲染")
        attach(name: "02-detail")

        app.navigationBars.buttons.element(boundBy: 0).tap()

        app.tabBars.buttons["知识"].tap()
        XCTAssertTrue(app.navigationBars["知识库"].waitForExistence(timeout: 5), "知识库未打开")
        attach(name: "03-library")

        app.tabBars.buttons["随笔"].tap()
        XCTAssertTrue(app.navigationBars["随笔"].waitForExistence(timeout: 5), "随笔未打开")
        attach(name: "04-essays")

        app.tabBars.buttons["搜索"].tap()
        XCTAssertTrue(app.navigationBars["搜索"].waitForExistence(timeout: 5), "搜索未打开")

        let field = app.textFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 5), "搜索框不存在")
        field.tap()
        field.typeText("日丰")
        XCTAssertTrue(app.staticTexts["日丰产品 FAQ"].waitForExistence(timeout: 5), "搜索结果为空")
        attach(name: "05-search")
    }

    private func attach(name: String) {
        let screenshot = XCUIScreen.main.screenshot()

        let attachment = XCTAttachment(screenshot: screenshot)
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)

        let url = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("\(name).png")
        try? screenshot.pngRepresentation.write(to: url)
        print("SHOT_PATH \(url.path)")
    }
}
