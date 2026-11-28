import Foundation
import Capacitor
import ContactsUI

/// The page's `ContactPicker` plugin: show the system picker and return the people chosen.
/// The picker needs no Contacts permission of its own; the app only ever sees what was picked.
@objc(ContactPickerPlugin)
public class ContactPickerPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "ContactPickerPlugin"
    public let jsName = "ContactPicker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise)
    ]

    private var pending: CAPPluginCall?

    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pending?.resolve(["items": []])
            guard var top = self.bridge?.viewController else { call.resolve(["items": []]); return }
            while let next = top.presentedViewController { top = next }
            self.pending = call
            let picker = CNContactPickerViewController()
            picker.delegate = self
            picker.displayedPropertyKeys = [CNContactEmailAddressesKey, CNContactPhoneNumbersKey, CNContactOrganizationNameKey, CNContactJobTitleKey, CNContactPostalAddressesKey]
            top.present(picker, animated: true)
        }
    }

    // Implementing the multi-select callback is what turns multi-select on.
    public func contactPicker(_ picker: CNContactPickerViewController, didSelect contacts: [CNContact]) {
        pending?.resolve(["items": contacts.map(Self.item)])
        pending = nil
    }

    public func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        pending?.resolve(["items": []])
        pending = nil
    }

    /// The town on the card: the home address if there is one, else the first address that names a city.
    private static func city(_ c: CNContact) -> String {
        guard c.isKeyAvailable(CNContactPostalAddressesKey) else { return "" }
        let named = c.postalAddresses.filter { !$0.value.city.isEmpty }
        let pick = named.first { $0.label == CNLabelHome } ?? named.first
        return pick?.value.city ?? ""
    }

    private static func item(_ c: CNContact) -> [String: String] {
        let name = CNContactFormatter.string(from: c, style: .fullName) ?? [c.givenName, c.familyName].filter { !$0.isEmpty }.joined(separator: " ")
        return [
            "name": name,
            "email": (c.emailAddresses.first?.value as String?) ?? "",
            "phone": c.phoneNumbers.first?.value.stringValue ?? "",
            "company": c.organizationName,
            "title": c.jobTitle,
            "city": city(c)
        ]
    }
}
