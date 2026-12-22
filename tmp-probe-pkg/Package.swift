// swift-tools-version: 6.0
import PackageDescription
let package = Package(
    name: "DemoSwift",
    dependencies: [
        .package(url: "https://example.com/litenvi/litenvi-swift.git", from: "1.0.0")
    ],
    targets: [
        .testTarget(name: "LiteUITests", dependencies: [], path: "Tests/Library/LiteUITests")
    ]
)