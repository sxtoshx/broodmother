import SwiftUI

extension Color {
    static let canvas = Color("Background")
    static let card = Color("Card")
    static let raised = Color("Raised")
    static let line = Color("Line")
    static let cheese = Color("Cheese")
    static let ketchupDeep = Color("KetchupDeep")
    static let muted = Color("Muted")
    static let cream = Color("Cream")
}

extension ShapeStyle where Self == AngularGradient {
    static var ring: AngularGradient {
        AngularGradient(colors: [.cheese, .accentColor, .ketchupDeep, .cheese], center: .center, angle: .degrees(210))
    }
}

struct Wordmark: View {
    var size: CGFloat = 30

    var body: some View {
        HStack(spacing: 0) {
            Text("КАЛ").foregroundStyle(Color.accentColor)
            Text("ории").foregroundStyle(Color.cream)
        }
        .font(.custom("RubikWetPaint-Regular", fixedSize: size))
        .fontDesign(nil)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("КАЛории")
    }
}

struct Avatar: View {
    @Environment(AppModel.self) private var model
    let path: String
    let name: String
    var size: CGFloat = 36

    var body: some View {
        ZStack {
            Circle().fill(Color.raised)
            Text(String(name.prefix(1)).uppercased())
                .font(.system(size: size * 0.42, weight: .bold, design: .rounded))
                .foregroundStyle(Color.muted)
            RemoteImage(url: model.url(path), pixels: size * 3, placeholder: .clear)
                .clipShape(Circle())
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

struct Tile: View {
    @Environment(AppModel.self) private var model
    let post: Post

    var body: some View {
        RemoteImage(url: model.url(post.photo), pixels: 420)
            .aspectRatio(1, contentMode: .fit)
            .overlay(alignment: .bottomLeading) {
                HStack(spacing: 4) {
                    if post.likes > 0 {
                        HStack(spacing: 2) {
                            Text(Reaction.allCases.max { post.count($0) < post.count($1) }?.emoji ?? "❤️")
                            Text("\(post.likes)").monospacedDigit()
                        }
                        .modifier(TileBadge())
                    }
                    if post.comments > 0 {
                        HStack(spacing: 3) {
                            Image(systemName: "bubble.left.fill").font(.system(size: 9, weight: .bold))
                            Text("\(post.comments)").monospacedDigit()
                        }
                        .modifier(TileBadge())
                    }
                }
                .padding(5)
                .accessibilityHidden(true)
            }
            .overlay(alignment: .topLeading) {
                if post.pictures.count > 1 {
                    Image(systemName: "square.stack.fill")
                        .font(.caption2)
                        .foregroundStyle(.white)
                        .padding(5)
                        .background(.black.opacity(0.55), in: Circle())
                        .padding(5)
                        .accessibilityHidden(true)
                }
            }
            .overlay(alignment: .topTrailing) {
                if !post.wins.isEmpty {
                    Image(systemName: "trophy.fill")
                        .font(.caption2)
                        .foregroundStyle(Color.cheese)
                        .padding(5)
                        .background(.black.opacity(0.55), in: Circle())
                        .padding(5)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(post.name): \(post.items.joined(separator: ", ")), \(Format.kcal(post))\(post.comments > 0 ? ", комментариев: \(post.comments)" : "")")
            .accessibilityAddTraits(.isButton)
    }
}

struct TileBadge: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(.caption2.weight(.bold))
            .padding(.horizontal, 6)
            .padding(.vertical, 3)
            .background(.black.opacity(0.55), in: Capsule())
            .foregroundStyle(.white)
    }
}

struct Grid3<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 3), spacing: 4) { content }
    }
}

struct ToastView: View {
    @Environment(AppModel.self) private var model
    let toast: Toast

    var body: some View {
        HStack(spacing: 12) {
            Text(toast.text)
                .font(.subheadline.weight(.medium))
                .foregroundStyle(Color.cream)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let title = toast.actionTitle {
                Button(title) { model.perform(toast) }
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(Color.cheese)
                    .accessibilityIdentifier("toast-action")
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 14)
        .background(Color.raised, in: Capsule())
        .overlay(Capsule().strokeBorder(Color.line))
        .shadow(color: .black.opacity(0.4), radius: 16, y: 6)
        .padding(.horizontal, 16)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("toast")
        .task(id: toast.id) {
            try? await Task.sleep(for: .seconds(toast.seconds))
            if model.toast?.id == toast.id { withAnimation(.spring(duration: 0.35)) { model.toast = nil } }
        }
    }
}

struct ReactionChip: View {
    let reaction: Reaction
    let count: Int
    let chosen: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Text(reaction.emoji).font(.title3)
                if count > 0 {
                    Text("\(count)").font(.subheadline.weight(.bold)).monospacedDigit()
                }
            }
            .padding(.horizontal, 12)
            .frame(height: 40)
            .background(chosen ? Color.accentColor.opacity(0.22) : Color.card, in: Capsule())
            .overlay(Capsule().strokeBorder(chosen ? Color.accentColor : Color.line, lineWidth: chosen ? 2 : 1))
            .scaleEffect(chosen ? 1.06 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.55), value: chosen)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(reaction.title), \(count)")
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .accessibilityIdentifier("reaction-\(reaction.rawValue)")
    }
}

struct Squish: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.9 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.5), value: configuration.isPressed)
    }
}

struct Ghost: View {
    var corner: CGFloat = 12

    var body: some View {
        RoundedRectangle(cornerRadius: corner, style: .continuous)
            .fill(Color.raised)
            .opacity(0.7)
    }
}

struct Flame: View {
    let days: Int

    var body: some View {
        HStack(spacing: 1) {
            Image(systemName: "flame.fill")
            Text("\(days)").monospacedDigit()
        }
        .font(.system(size: 11, weight: .heavy, design: .rounded))
        .foregroundStyle(.white)
        .padding(.horizontal, 5)
        .padding(.vertical, 2)
        .background(Color.accentColor, in: Capsule())
        .overlay(Capsule().strokeBorder(Color.canvas, lineWidth: 2))
        .accessibilityLabel("\(Format.days(days)) подряд")
    }
}
