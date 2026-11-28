import Foundation
import Capacitor
import ContactsUI

/// The page's `ContactPicker` plugin. `pick` shows the system picker and returns the people chosen; it needs no
/// permission, and the app sees only what was picked. `all` asks for the Contacts permission and returns everyone.
@objc(ContactPickerPlugin)
public class ContactPickerPlugin: CAPPlugin, CAPBridgedPlugin, CNContactPickerDelegate {
    public let identifier = "ContactPickerPlugin"
    public let jsName = "ContactPicker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "all", returnType: CAPPluginReturnPromise)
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

    /// Everyone in the phone's contacts. Asks permission the first time; on iOS 18 and later the person may share only some.
    /// Cards for a company rather than a person are left out.
    @objc func all(_ call: CAPPluginCall) {
        let store = CNContactStore()
        store.requestAccess(for: .contacts) { granted, _ in
            guard granted else { call.resolve(["items": [], "denied": true]); return }
            DispatchQueue.global(qos: .userInitiated).async {
                let keys: [CNKeyDescriptor] = [
                    CNContactFormatter.descriptorForRequiredKeys(for: .fullName),
                    CNContactTypeKey as CNKeyDescriptor, CNContactGivenNameKey as CNKeyDescriptor, CNContactFamilyNameKey as CNKeyDescriptor,
                    CNContactEmailAddressesKey as CNKeyDescriptor, CNContactPhoneNumbersKey as CNKeyDescriptor,
                    CNContactOrganizationNameKey as CNKeyDescriptor, CNContactJobTitleKey as CNKeyDescriptor, CNContactPostalAddressesKey as CNKeyDescriptor
                ]
                var items: [[String: String]] = []
                do {
                    try store.enumerateContacts(with: CNContactFetchRequest(keysToFetch: keys)) { c, _ in
                        if c.contactType == .person { let one = Self.item(c); if !(one["name"] ?? "").isEmpty { items.append(one) } }
                    }
                    call.resolve(["items": items])
                } catch {
                    call.reject("Could not read contacts.", nil, error)
                }
            }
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

    /// The address to take the town from: home if there is one, else the first that names a city.
    private static func address(_ c: CNContact) -> CNPostalAddress? {
        guard c.isKeyAvailable(CNContactPostalAddressesKey) else { return nil }
        let named = c.postalAddresses.filter { !$0.value.city.isEmpty }
        return (named.first { $0.label == CNLabelHome } ?? named.first)?.value
    }

    private static func item(_ c: CNContact) -> [String: String] {
        let name = CNContactFormatter.string(from: c, style: .fullName) ?? [c.givenName, c.familyName].filter { !$0.isEmpty }.joined(separator: " ")
        let `where` = address(c)
        return [
            "name": name,
            "email": (c.emailAddresses.first?.value as String?) ?? "",
            "phone": c.phoneNumbers.first?.value.stringValue ?? "",
            "company": c.organizationName,
            "title": c.jobTitle,
            "city": where?.city ?? "",
            "state": where?.state ?? ""
        ]
    }
}
