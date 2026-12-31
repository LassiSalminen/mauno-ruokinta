import SwiftUI
import WidgetKit

private struct Shared: Decodable {
    struct Meal: Decodable { let name: String; let time: String }
    struct Pet: Decodable { let id: String, dog: String, kind: String, meals: [Meal], done: [String: String] }
    /// Muu kieli kuin suomi: sovellus tallentaa tekstit. Suomeksi kohtaa ei ole.
    struct Texts: Decodable { let sep: String?, at: String?, all: String?, given: String?, count: String? }
    let day: String, pets: [Pet], l: Texts?
}

struct MealEntry: TimelineEntry {
    let date: Date
    var dog = "Nomps", icon = "🐾", line = "Avaa sovellus ja lisää lemmikki", short = "–"
    var next: String?, url: URL?
    var count = 0, total = 1
    var give = "{0} annettu"
}

private func fill(_ text: String, _ a: String, _ b: String = "") -> String {
    text.replacingOccurrences(of: "{0}", with: a).replacingOccurrences(of: "{1}", with: b)
}

private func clock(_ s: Shared, _ t: String) -> String {
    guard let sep = s.l?.sep, sep != ".", t.count >= 5 else { return t }
    return t.prefix(2) + sep + t.dropFirst(3)
}

private func entry(_ date: Date) -> MealEntry {
    var e = MealEntry(date: date)
    guard let raw = UserDefaults(suiteName: "group.com.maunoapp.koira")?.string(forKey: "widget"),
          let s = try? JSONDecoder().decode(Shared.self, from: Data(raw.utf8)), !s.pets.isEmpty else { return e }
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    let day = String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    // Eilisen kirjaukset eivät näy tänään, vaikka sovellusta ei olisi avattu.
    let many = s.pets.count > 1
    e.give = s.l?.given ?? e.give
    var next: (pet: Shared.Pet, index: Int)?, last: String?
    for pet in s.pets {
        let done = s.day == day ? pet.done : [:]
        for (i, meal) in pet.meals.enumerated() {
            if let d = done[String(i)] { e.count += 1; last = "✓ \(meal.name) \(clock(s, d))" }
            else if next == nil || meal.time < next!.pet.meals[next!.index].time { next = (pet, i) }
        }
    }
    e.total = max(1, s.pets.reduce(0) { $0 + $1.meals.count })
    if let n = next {
        let meal = n.pet.meals[n.index]
        e.dog = n.pet.dog; e.icon = n.pet.kind == "kissa" ? "🐱" : "🐶"
        e.next = many ? "\(n.pet.dog): \(meal.name.lowercased())" : meal.name
        e.url = URL(string: "com.maunoapp.koira://anna/\(day)/\(n.pet.id)/\(n.index)")
        e.short = fill(s.l?.at ?? "{0} klo {1}", meal.name, clock(s, meal.time))
        e.line = many ? fill(s.l?.count ?? "Annettu {0}/{1}", String(e.count), String(e.total)) : last ?? e.short
    } else {
        e.dog = s.pets.map(\.dog).joined(separator: ", "); e.icon = many ? "🐾" : s.pets[0].kind == "kissa" ? "🐱" : "🐶"
        e.short = s.l?.all ?? "Kaikki annettu ✓"; e.line = e.short
    }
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
    private let brown = Color(red: 0.227, green: 0.200, blue: 0.169), ink = Color(red: 0.169, green: 0.149, blue: 0.125)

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
                Text("\(e.icon) \(e.dog)").font(.headline).foregroundColor(ink)
                Text(e.line).font(.subheadline).foregroundColor(ink)
                if e.line != e.short { Text(e.short).font(.subheadline).foregroundColor(ink) }
                Spacer(minLength: 0)
                if family == .systemMedium, let next = e.next, let url = e.url {
                    Link(destination: url) { Text(fill(e.give, next)).font(.headline).foregroundColor(.white).frame(maxWidth: .infinity, minHeight: 44).background(brown).cornerRadius(12) }
                }
            }.lineLimit(2).minimumScaleFactor(0.8).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

private extension View {
    @ViewBuilder func widgetBackground() -> some View {
        let bg = Color(red: 0.902, green: 0.878, blue: 0.839)
        if #available(iOS 17.0, *) { containerBackground(for: .widget) { bg } } else { padding().background(bg) }
    }
}

@main
struct MaunoWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "MaunoWidget", provider: Provider()) { MealView(e: $0).widgetBackground() }
            .configurationDisplayName("Onko ruoka annettu?").description("Tämän päivän ruoat yhdellä silmäyksellä.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}
