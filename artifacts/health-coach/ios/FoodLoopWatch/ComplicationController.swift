// ComplicationController — watchOS Complications
// Shows the Biological Score on watch faces.
// Reads from Watch-local UserDefaults (written by WatchConnectivityManager
// after iPhone sends snapshot via WatchConnectivity). NOT App Group UserDefaults
// (App Groups do not synchronize between iPhone and Apple Watch devices).

import ClockKit
import WatchKit

class ComplicationController: NSObject, CLKComplicationDataSource {

    // MARK: - Complication Configuration

    func getComplicationDescriptors(handler: @escaping ([CLKComplicationDescriptor]) -> Void) {
        let descriptors = [
            CLKComplicationDescriptor(
                identifier: "FoodLoopBioScore",
                displayName: "Biological Score",
                supportedFamilies: CLKComplicationFamily.allCases
            )
        ]
        handler(descriptors)
    }

    func handleSharedComplicationDescriptors(_ complicationDescriptors: [CLKComplicationDescriptor]) {}

    // MARK: - Timeline

    func getTimelineEndDate(for complication: CLKComplication, withHandler handler: @escaping (Date?) -> Void) {
        handler(nil)
    }

    func getPrivacyBehavior(for complication: CLKComplication, withHandler handler: @escaping (CLKComplicationPrivacyBehavior) -> Void) {
        handler(.showOnLockScreen)
    }

    func getCurrentTimelineEntry(for complication: CLKComplication, withHandler handler: @escaping (CLKComplicationTimelineEntry?) -> Void) {
        // Read the Watch-local snapshot written by WatchConnectivityManager.
        // This data was pushed from the iPhone via updateApplicationContext/transferUserInfo.
        let snap = WatchConnectivityManager.loadLocal()
        let score = snap?.score ?? 0
        let category = snap?.category ?? "–"
        let pillar = snap?.limitingPillarLabel ?? "–"

        let template = makeTemplate(family: complication.family, score: score, category: category, pillar: pillar)
        if let template = template {
            handler(CLKComplicationTimelineEntry(date: Date(), complicationTemplate: template))
        } else {
            handler(nil)
        }
    }

    func getTimelineEntries(for complication: CLKComplication, after date: Date, limit: Int, withHandler handler: @escaping ([CLKComplicationTimelineEntry]?) -> Void) {
        handler(nil)
    }

    // MARK: - Sample Data (shown when user browses complication gallery)

    func getLocalizableSampleTemplate(for complication: CLKComplication, withHandler handler: @escaping (CLKComplicationTemplate?) -> Void) {
        handler(makeTemplate(family: complication.family, score: 74, category: "Good", pillar: "Recover"))
    }

    // MARK: - Template Builder

    private func makeTemplate(family: CLKComplicationFamily, score: Int, category: String, pillar: String) -> CLKComplicationTemplate? {
        let scoreStr = score > 0 ? "\(score)" : "–"
        let bioLabel = "BIO"
        let fullLabel = score > 0 ? "Score \(score) · \(category)" : "FoodLoop"

        switch family {
        case .modularSmall:
            let t = CLKComplicationTemplateModularSmallStackText()
            t.line1TextProvider = CLKSimpleTextProvider(text: scoreStr, shortText: scoreStr)
            t.line2TextProvider = CLKSimpleTextProvider(text: bioLabel)
            return t

        case .modularLarge:
            let t = CLKComplicationTemplateModularLargeStandardBody()
            t.headerTextProvider = CLKSimpleTextProvider(text: "FoodLoop")
            t.body1TextProvider = CLKSimpleTextProvider(text: "\(scoreStr) · \(category)")
            t.body2TextProvider = CLKSimpleTextProvider(text: pillar)
            return t

        case .utilitarianSmall:
            let t = CLKComplicationTemplateUtilitarianSmallFlat()
            t.textProvider = CLKSimpleTextProvider(text: scoreStr, shortText: scoreStr)
            return t

        case .utilitarianSmallFlat:
            let t = CLKComplicationTemplateUtilitarianSmallFlat()
            t.textProvider = CLKSimpleTextProvider(text: scoreStr, shortText: scoreStr)
            return t

        case .utilitarianLarge:
            let t = CLKComplicationTemplateUtilitarianLargeFlat()
            t.textProvider = CLKSimpleTextProvider(text: fullLabel, shortText: "Score \(scoreStr)")
            return t

        case .circularSmall:
            let t = CLKComplicationTemplateCircularSmallStackText()
            t.line1TextProvider = CLKSimpleTextProvider(text: scoreStr)
            t.line2TextProvider = CLKSimpleTextProvider(text: bioLabel)
            return t

        case .extraLarge:
            let t = CLKComplicationTemplateExtraLargeStackText()
            t.line1TextProvider = CLKSimpleTextProvider(text: scoreStr)
            t.line2TextProvider = CLKSimpleTextProvider(text: bioLabel)
            return t

        case .graphicCorner:
            let t = CLKComplicationTemplateGraphicCornerStackText()
            t.innerTextProvider = CLKSimpleTextProvider(text: scoreStr)
            t.outerTextProvider = CLKSimpleTextProvider(text: "BIO SCORE")
            return t

        case .graphicCircular:
            let t = CLKComplicationTemplateGraphicCircularStackText()
            t.line1TextProvider = CLKSimpleTextProvider(text: scoreStr)
            t.line2TextProvider = CLKSimpleTextProvider(text: bioLabel)
            return t

        case .graphicBezel:
            let circularTemplate = CLKComplicationTemplateGraphicCircularStackText()
            circularTemplate.line1TextProvider = CLKSimpleTextProvider(text: scoreStr)
            circularTemplate.line2TextProvider = CLKSimpleTextProvider(text: bioLabel)
            let t = CLKComplicationTemplateGraphicBezelCircularText()
            t.circularTemplate = circularTemplate
            t.textProvider = CLKSimpleTextProvider(text: fullLabel, shortText: "Score \(scoreStr)")
            return t

        case .graphicRectangular:
            let t = CLKComplicationTemplateGraphicRectangularStandardBody()
            t.headerTextProvider = CLKSimpleTextProvider(text: "Biological Score")
            t.body1TextProvider = CLKSimpleTextProvider(text: "\(scoreStr) · \(category)")
            t.body2TextProvider = CLKSimpleTextProvider(text: pillar)
            return t

        case .graphicExtraLarge:
            let t = CLKComplicationTemplateGraphicExtraLargeCircularStackText()
            t.line1TextProvider = CLKSimpleTextProvider(text: scoreStr)
            t.line2TextProvider = CLKSimpleTextProvider(text: category)
            return t

        @unknown default:
            return nil
        }
    }
}
