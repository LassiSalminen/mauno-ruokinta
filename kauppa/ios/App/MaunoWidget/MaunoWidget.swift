import SwiftUI
import WidgetKit

private struct Shared: Decodable {
    struct Meal: Decodable { let name: String; let time: String }
    let dog: String, day: String, meals: [Meal], done: [String: String]
}

struct MealEntry: TimelineEntry {
    let date: Date
    var dog = "Mauno", line = "Avaa sovellus ja lisää koira", short = "–"
    var next: String?, url: URL?
    var count = 0, total = 1
}

private func entry(_ date: Date) -> MealEntry {
    var e = MealEntry(date: date)
    guard let raw = UserDefaults(suiteName: "group.com.maunoapp.koira")?.string(forKey: "widget"),
          let s = try? JSONDecoder().decode(Shared.self, from: Data(raw.utf8)), !s.meals.isEmpty else { return e }
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    let day = String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    // Eilisen kirjaukset eivät näy tänään, vaikka sovellusta ei olisi avattu.
    let done = s.day == day ? s.done : [:]
    e.dog = s.dog; e.total = s.meals.count; e.count = s.meals.indices.filter { done[String($0)] != nil }.count
    if let i = s.meals.indices.first(where: { done[String($0)] == nil }) {
        e.next = s.meals[i].name; e.url = URL(string: "com.maunoapp.koira://anna/\(day)/\(i)")
        e.short = "\(s.meals[i].name) klo \(s.meals[i].time)"
    } else { e.short = "Kaikki annettu ✓" }
    if let last = s.meals.indices.last(where: { done[String($0)] != nil }), e.next != nil {
        e.line = "✓ \(s.meals[last].name) \(done[String(last)]!)"
    } else { e.line = e.short }
    return e
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> MealEntry { MealEntry(date: Date(), line: "✓ Aamuruoka 07.30", short: "Iltaruoka klo 17.00", next: "Iltaruoka", count: 1, total: 2) }
    func getSnapshot(in context: Context, completion: @escaping (MealEntry) -> Void) { completion(context.isPreview ? placeholder(in: context) : entry(Date())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<MealEntry>) -> Void) {
        let now = Date(), next = Calendar.current.startOfDay(for: Calendar.current.date(byAdding: .day, value: 1, to: now)!)
        completion(Timeline(entries: [entry(now), entry(next)], policy: .atEnd))
    }
}

struct MealView: View {
    @Environment(\.widgetFamily) var family
    let e: MealEntry
    private let green = Color(red: 0.294, green: 0.518, blue: 0.192), ink = Color(red: 0.122, green: 0.184, blue: 0.094)

    var body: some View {
        switch family {
        case .accessoryInline: Text("🐾 \(e.short)")
        case .accessoryCircular:
            Gauge(value: Double(e.count), in: 0...Double(e.total)) { Image(systemName: "pawprint.fill") } currentValueLabel: { Text("\(e.count)/\(e.total)") }.gaugeStyle(.accessoryCircular)
        case .accessoryRectangular:
            VStack(alignment: .leading) { Label(e.dog, systemImage: "pawprint.fill").font(.headline); Text(e.line); if e.line != e.short { Text(e.short) } }
                .lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 4) {
                Text("🐶 \(e.dog)").font(.headline).foregroundColor(ink)
                Text(e.line).font(.subheadline).foregroundColor(green)
                if e.line != e.short { Text(e.short).font(.subheadline).foregroundColor(ink) }
                Spacer(minLength: 0)
                if family == .systemMedium, let next = e.next, let url = e.url {
                    Link(destination: url) { Text("\(next) annettu").font(.headline).foregroundColor(.white).frame(maxWidth: .infinity, minHeight: 44).background(green).cornerRadius(12) }
                }
            }.lineLimit(2).minimumScaleFactor(0.8).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

private extension View {
    @ViewBuilder func widgetBackground() -> some View {
        let bg = Color(red: 0.937, green: 0.965, blue: 0.925)
        if #available(iOS 17.0, *) { containerBackground(for: .widget) { bg } } else { padding().background(bg) }
    }
}

@main
struct MaunoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MaunoWidget", provider: Provider()) { MealView(e: $0).widgetBackground() }
            .configurationDisplayName("Onko koira syönyt?").description("Tämän päivän ruoat yhdellä silmäyksellä.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}
