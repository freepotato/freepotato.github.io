import SwiftUI

enum Theme {
    static let sage = Color(red: 0.310, green: 0.478, blue: 0.400)
    static let sageDeep = Color(red: 0.231, green: 0.384, blue: 0.318)

    /// 与站点一致的米白 / 墨色背景
    static let background = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor(red: 0.067, green: 0.071, blue: 0.063, alpha: 1)
            : UIColor(red: 0.980, green: 0.976, blue: 0.965, alpha: 1)
    })

    /// 卡片与浮层表面色
    static let surface = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor(red: 0.094, green: 0.102, blue: 0.090, alpha: 1)
            : UIColor(red: 1.0, green: 0.992, blue: 0.973, alpha: 1)
    })

    static let hairline = Color(uiColor: UIColor { trait in
        trait.userInterfaceStyle == .dark
            ? UIColor(red: 0.165, green: 0.173, blue: 0.157, alpha: 1)
            : UIColor(red: 0.902, green: 0.886, blue: 0.847, alpha: 1)
    })
}
