import SwiftUI

struct SpicetifyStudioView: View {
    @EnvironmentObject var library: LibraryStore
    @EnvironmentObject var player: AudioPlayerManager
    let onOpenSpotifyWeb: () -> Void

    @State private var studioTab = 0
    @State private var themeSearch = ""
    @State private var marketQuery = ""
    @State private var marketItems: [MarketplaceThemeItem] = []
    @State private var loadingMarket = false
    @State private var marketError: String?
    @State private var installingRepo: String?

    @State private var releaseInfo: ReleaseInfo?
    @State private var updateStatus: String?
    @State private var checkingUpdate = false

    private var theme: SpicetifyTheme { library.activeTheme }
    private let quickAccents = ["#1DB954", "#CBA6F7", "#60CDFF", "#FF4D6D", "#FACC15", "#00F5D4", "#FF8C42", "#F472B6", "#FFFFFF"]

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                HStack {
                    Text("Rustify Vanced · Spicetify")
                        .font(.headline.bold())
                        .foregroundColor(theme.textColor)
                    Spacer()
                    Button(action: onOpenSpotifyWeb) {
                        Image(systemName: "globe")
                            .foregroundColor(theme.accentColor)
                            .padding(8)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)

                Picker("Sección", selection: $studioTab) {
                    Text("Temas").tag(0)
                    Text("Tienda").tag(1)
                    Text("Ajustes").tag(2)
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, 16)
                .padding(.vertical, 10)

                ScrollView {
                    switch studioTab {
                    case 0: themesTab
                    case 1: marketplaceTab
                    default: settingsTab
                    }
                }
            }
            .background(theme.mainColor.ignoresSafeArea())
        }
    }

    private var themesTab: some View {
        let filtered = library.allThemes.filter {
            themeSearch.isEmpty || $0.name.localizedCaseInsensitiveContains(themeSearch) || $0.tagline.localizedCaseInsensitiveContains(themeSearch)
        }
        return VStack(alignment: .leading, spacing: 16) {
            // Active scheme switcher for multi-scheme color.ini themes
            if let activeCustom = library.customThemes.first(where: { $0.id == library.settings.themeId }),
               activeCustom.schemes.count > 1 {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Variantes de \(activeCustom.name)")
                        .font(.subheadline.bold())
                        .foregroundColor(theme.textColor)
                        .padding(.horizontal, 16)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(activeCustom.schemes, id: \.name) { sc in
                                let on = sc.name == activeCustom.activeScheme
                                Button(sc.name) {
                                    library.selectScheme(themeId: activeCustom.id, schemeName: sc.name)
                                }
                                .font(.caption.bold())
                                .foregroundColor(on ? .black : theme.textColor)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(on ? theme.accentColor : theme.cardColor)
                                .clipShape(Capsule())
                            }
                        }
                        .padding(.horizontal, 16)
                    }
                }
            }

            // Quick accent color dots
            VStack(alignment: .leading, spacing: 8) {
                Text("Color de acento")
                    .font(.subheadline.bold())
                    .foregroundColor(theme.textColor)
                    .padding(.horizontal, 16)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        Button("Tema") {
                            library.settings.customAccentHex = ""
                        }
                        .font(.caption2.bold())
                        .foregroundColor(theme.textColor)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 8)
                        .background(theme.cardColor)
                        .clipShape(Capsule())

                        ForEach(quickAccents, id: \.self) { hex in
                            let selected = library.settings.customAccentHex.caseInsensitiveCompare(hex) == .orderedSame
                            Circle()
                                .fill(Color(hex: hex))
                                .frame(width: 30, height: 30)
                                .overlay(Circle().stroke(.white, lineWidth: selected ? 2.5 : 0))
                                .onTapGesture { library.settings.customAccentHex = hex }
                        }
                    }
                    .padding(.horizontal, 16)
                }
            }

            // Filter
            TextField("Filtrar temas (\(filtered.count))...", text: $themeSearch)
                .padding(10)
                .background(theme.cardColor)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .foregroundColor(theme.textColor)
                .padding(.horizontal, 16)

            // 2-col Theme preview grid
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                ForEach(filtered) { item in
                    let isSel = item.id == library.settings.themeId
                    VStack(alignment: .leading, spacing: 6) {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(spacing: 5) {
                                Circle().fill(item.sidebarColor).frame(width: 11, height: 11)
                                Circle().fill(item.cardColor).frame(width: 11, height: 11)
                                Circle().fill(item.accentColor).frame(width: 11, height: 11)
                                Spacer()
                                if isSel {
                                    Image(systemName: "checkmark.circle.fill")
                                        .foregroundColor(item.accentColor)
                                        .font(.caption)
                                }
                            }
                            Text(item.name)
                                .font(.caption.bold())
                                .foregroundColor(item.textColor)
                                .lineLimit(1)
                            Text(item.tagline)
                                .font(.caption2)
                                .foregroundColor(item.subtextColor)
                                .lineLimit(1)
                        }
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(item.mainColor)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .overlay(
                            RoundedRectangle(cornerRadius: 12)
                                .stroke(isSel ? item.accentColor : item.cardColor, lineWidth: isSel ? 2 : 1)
                        )
                        .onTapGesture {
                            library.settings.themeId = item.id
                            library.settings.customAccentHex = ""
                        }

                        if item.isCustom {
                            Button("Quitar tema", role: .destructive) {
                                library.removeCustomTheme(item)
                            }
                            .font(.caption2)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
        }
    }

    private var marketplaceTab: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                TextField("Buscar temas en Spicetify Marketplace...", text: $marketQuery)
                    .foregroundColor(theme.textColor)
                    .submitLabel(.search)
                    .onSubmit { Task { await loadMarketplace() } }
                Button("Buscar") { Task { await loadMarketplace() } }
                    .font(.caption.bold())
                    .foregroundColor(.black)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(theme.accentColor)
                    .clipShape(Capsule())
            }
            .padding(10)
            .background(theme.cardColor)
            .clipShape(RoundedRectangle(cornerRadius: 10))
            .padding(.horizontal, 16)

            if loadingMarket {
                HStack { Spacer(); ProgressView("Cargando Marketplace...").tint(theme.accentColor); Spacer() }
                    .padding(.top, 30)
            } else if let err = marketError {
                Text(err)
                    .font(.subheadline)
                    .foregroundColor(.red.opacity(0.9))
                    .padding(.horizontal, 16)
            } else {
                LazyVStack(spacing: 12) {
                    ForEach(marketItems) { item in
                        let installed = library.customThemes.contains { $0.name.lowercased() == item.name.lowercased() }
                        VStack(alignment: .leading, spacing: 8) {
                            if !item.previewURL.isEmpty, let u = URL(string: item.previewURL) {
                                AsyncImage(url: u) { phase in
                                    if case .success(let img) = phase {
                                        img.resizable().scaledToFill().frame(height: 150).clipped()
                                    }
                                }
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                            }
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(item.name).font(.body.bold()).foregroundColor(theme.textColor)
                                    Text("\(item.author) · ★ \(item.stars)").font(.caption).foregroundColor(theme.subtextColor)
                                }
                                Spacer()
                                Button {
                                    Task { await installMarketTheme(item) }
                                } label: {
                                    if installingRepo == item.id {
                                        ProgressView().tint(.black)
                                    } else {
                                        Text(installed ? "Actualizar" : "Instalar").font(.caption.bold())
                                    }
                                }
                                .foregroundColor(.black)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 7)
                                .background(theme.accentColor)
                                .clipShape(Capsule())
                            }
                            if !item.description.isEmpty {
                                Text(item.description)
                                    .font(.caption)
                                    .foregroundColor(theme.subtextColor)
                                    .lineLimit(2)
                            }
                        }
                        .padding(12)
                        .background(theme.cardColor)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                        .padding(.horizontal, 16)
                    }
                }
            }
        }
        .padding(.bottom, 24)
        .task {
            if marketItems.isEmpty { await loadMarketplace() }
        }
    }

    private var settingsTab: some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Apariencia del Reproductor")
                    .font(.headline)
                    .foregroundColor(theme.textColor)
                Toggle("Fondo ambiental difuminado", isOn: $library.settings.ambientPlayerBg)
                    .tint(theme.accentColor)
                Toggle("Zoom dinámico al pausar", isOn: $library.settings.zoomOnPause)
                    .tint(theme.accentColor)
                Toggle("Carátula giratoria de vinilo", isOn: $library.settings.vinylCover)
                    .tint(theme.accentColor)
                Toggle("Pantalla encendida en Spicy Lyrics", isOn: $library.settings.keepScreenOnLyrics)
                    .tint(theme.accentColor)
                VStack(alignment: .leading) {
                    Text("Redondeo de portadas: \(Int(library.settings.borderRadius))pt")
                        .font(.caption)
                        .foregroundColor(theme.subtextColor)
                    Slider(value: $library.settings.borderRadius, in: 0...24, step: 2)
                        .tint(theme.accentColor)
                }
            }
            .padding(14)
            .background(theme.cardColor)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .padding(.horizontal, 16)

            // GitHub Releases Updater
            VStack(alignment: .leading, spacing: 10) {
                Text("Actualizaciones (GitHub Releases)")
                    .font(.headline)
                    .foregroundColor(theme.textColor)
                Text("Versión instalada: v3.6.0 · Descarga el .ipa actualizado para AltStore / SideStore.")
                    .font(.caption)
                    .foregroundColor(theme.subtextColor)
                TextField("usuario/repo", text: $library.settings.githubRepo)
                    .font(.caption)
                    .padding(10)
                    .background(theme.mainColor)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                    .foregroundColor(theme.textColor)

                HStack(spacing: 10) {
                    Button {
                        Task { await checkUpdates() }
                    } label: {
                        if checkingUpdate {
                            ProgressView().tint(.black)
                        } else {
                            Text("Buscar actualización").font(.caption.bold())
                        }
                    }
                    .foregroundColor(.black)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(theme.accentColor)
                    .clipShape(Capsule())

                    if let rel = releaseInfo, rel.isNewer, let url = URL(string: rel.ipaDownloadURL) {
                        Link("Descargar v\(rel.latestVersion) (.ipa)", destination: url)
                            .font(.caption.bold())
                            .foregroundColor(theme.accentColor)
                    }
                }

                if let st = updateStatus {
                    Text(st)
                        .font(.caption)
                        .foregroundColor(theme.accentColor)
                }
            }
            .padding(14)
            .background(theme.cardColor)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .padding(.horizontal, 16)

            VStack(alignment: .leading, spacing: 8) {
                Text("Aviso legal")
                    .font(.headline)
                    .foregroundColor(theme.textColor)
                Text("Proyecto independiente, sin relación con Spotify AB, Google ni YouTube. No bloquea anuncios, no elude DRM y no desbloquea funciones de pago. Las marcas, portadas y letras pertenecen a sus titulares.")
                    .font(.caption)
                    .foregroundColor(theme.subtextColor)
                if let url = URL(string: "https://github.com/MiguelPerezDeBanos/Rustify-Vanced/blob/main/THIRD_PARTY_NOTICES") {
                    Link("Licencias de terceros", destination: url)
                        .font(.caption.bold())
                        .foregroundColor(theme.accentColor)
                }
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(theme.cardColor)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .padding(.horizontal, 16)
        }
        .padding(.bottom, 24)
    }

    private func loadMarketplace() async {
        loadingMarket = true
        marketError = nil
        do {
            marketItems = try await MusicServices.browseMarketplaceThemes(query: marketQuery)
        } catch {
            marketError = error.localizedDescription
        }
        loadingMarket = false
    }

    private func installMarketTheme(_ item: MarketplaceThemeItem) async {
        installingRepo = item.id
        defer { installingRepo = nil }
        do {
            let downloaded = try await MusicServices.downloadMarketplaceTheme(item)
            library.installCustomTheme(downloaded)
            player.statusMessage = "Tema '\(downloaded.name)' instalado y aplicado"
        } catch {
            player.statusMessage = error.localizedDescription
        }
    }

    private func checkUpdates() async {
        checkingUpdate = true
        defer { checkingUpdate = false }
        do {
            let info = try await MusicServices.checkGitHubRelease(repo: library.settings.githubRepo, currentVersion: "3.6.0")
            releaseInfo = info
            updateStatus = info.isNewer ? "Nueva versión v\(info.latestVersion) disponible" : "Tienes la última versión (v3.6.0)"
        } catch {
            updateStatus = error.localizedDescription
        }
    }
}
