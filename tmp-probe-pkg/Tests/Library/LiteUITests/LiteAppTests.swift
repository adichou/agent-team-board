import Testing

@Suite("样例套件显示名", .serialized)
struct LiteAppTests {
    @Test func testLaunchWithoutTasksAllowsOmittingAssertion() {
        #expect(Bool(true))
    }
}
