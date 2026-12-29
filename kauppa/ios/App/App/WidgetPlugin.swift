import Capacitor
import WidgetKit

/// Sovellus antaa widgetille tiedot yhteisen App Group -säilön kautta.
@objc(WidgetPlugin)
class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WidgetPlugin"
    let jsName = "Widget"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "refresh", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "add", returnType: CAPPluginReturnPromise)
    ]

    @objc func refresh(_ call: CAPPluginCall) {
        let store = UserDefaults(suiteName: "group.com.maunoapp.koira")
        if let data = call.getString("data") { store?.set(data, forKey: "widget") } else { store?.removeObject(forKey: "widget") }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    /// iPhonessa sovellus ei voi lisätä widgetiä käyttäjän puolesta.
    @objc func add(_ call: CAPPluginCall) { call.resolve(["ok": false]) }
}

class MaunoViewController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(WidgetPlugin()) }
}
