# Shop-Tab-Icon reparieren

## What & Why
Das Shop-Icon fehlt in der unteren Navigationsleiste der FoodLoop-App. Ursache: In der nativen Tab-Variante (iOS 26+ „Liquid Glass", `NativeTabLayout`) ist das Shop-`Icon` zusammen mit einem selbstgebauten Warenkorb-Badge in einen `View`-Container verschachtelt. Native Tabs (`expo-router/unstable-native-tabs`) akzeptieren als Tab-Inhalt nur direkte `Icon`/`Label`/`Badge`-Kindelemente und filtern alles andere (inkl. das verschachtelte Icon) heraus — dadurch erscheint das Shop-Icon nicht. Die übrigen Tabs zeigen ihr Icon direkt als Kind und funktionieren deshalb.

## Done looks like
- Das Shop-Icon (Einkaufstasche) ist in der Navigationsleiste auf allen Geräten sichtbar — sowohl in der nativen Liquid-Glass-Variante als auch in der klassischen Tab-Variante.
- Der Warenkorb-Zähler/Badge erscheint weiterhin am Shop-Tab, wenn Artikel im Warenkorb liegen, und verschwindet bei leerem Warenkorb.
- Reihenfolge und Beschriftung der Tabs (Home, Loop, Connect, Coach, Shop) bleiben unverändert.
- Strikt monochromes (schwarz-weiß) Design bleibt gewahrt.

## Out of scope
- Keine Änderungen am Shop-Screen-Inhalt selbst, an der Warenkorb-Logik oder an anderen Tabs.
- Keine neuen Tabs, kein Redesign der Navigationsleiste.

## Steps
1. **Shop-Icon als direktes Kind setzen** — In der nativen Tab-Variante das Shop-`Icon` direkt als Kind des Tab-Triggers rendern (nicht mehr in einen `View` verschachtelt), analog zu den anderen Tabs, damit es nicht herausgefiltert wird.
2. **Warenkorb-Badge auf natives Badge umstellen** — Den selbstgebauten Overlay-Badge durch das native `Badge`-Element aus `expo-router/unstable-native-tabs` ersetzen, das den Warenkorb-Zähler anzeigt (und bei leerem Warenkorb ausgeblendet bleibt). Das monochrome Erscheinungsbild beibehalten.
3. **Beide Tab-Varianten verifizieren** — Sicherstellen, dass Icon und Badge in der nativen Variante korrekt erscheinen und die klassische Variante (`ClassicTabLayout`, mit `tabBarBadge`) unverändert weiter funktioniert.

## Relevant files
- `artifacts/health-coach/app/(tabs)/_layout.tsx:11-71`
- `artifacts/health-coach/app/(tabs)/shop.tsx`
