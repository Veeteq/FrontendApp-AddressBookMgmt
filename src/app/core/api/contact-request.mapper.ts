
import { ContactDraft, createContactDraft } from '../../features/contacts/model/contact-draft.model';
import { ContactItem } from '../../features/contacts/model/contact.model';
import { AddressRequest, CreateContactRequest } from './contact-request.model';

export function mapContactDraftToRequest(draft: ContactDraft): CreateContactRequest {
  const address = mapAddress(draft);

  const common = {
    ...(address && { address }),
    ...(draft.displayName.trim() && {displayName: draft.displayName.trim()}),
    ...(draft.bankAccountNumber.trim() && {bankAccountNumber: draft.bankAccountNumber.trim()}),
    ...(draft.tags.length > 0 && {tags: [...draft.tags]})
  };

  if (draft.type === 'PERSON') {
    return {
      ...common,
      contactType: 'PERSON',
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim()
    };
  }

  return {
    ...common,
    contactType: 'COMPANY',
    companyName: draft.companyName.trim(),
    ...(draft.taxId.trim() && {taxId: draft.taxId.trim()})
  };
}

export function mapContactToDraft(contact: ContactItem): ContactDraft {
  const draft = createContactDraft(contact.contactType);
  return {
    ...draft,
    type: contact.contactType,
    firstName: contact.contactType === 'PERSON' ? contact.firstName : '',
    lastName: contact.contactType === 'PERSON' ? contact.lastName : '',
    companyName: contact.contactType === 'COMPANY' ? contact.companyName : '',
    taxId: contact.contactType === 'COMPANY' ? contact.taxId ?? '' : '',
    displayName: contact.displayName ?? '',
    bankAccountNumber: contact.bankAccountNumber ?? '',
    tags: [...(contact.tags ?? [])],
    address: {
      country: contact.address?.country ?? '',
      postalCode: contact.address?.postcode ?? '',
      city: contact.address?.city ?? '',
      street: contact.address?.street ?? '',
    },
  };
}

function mapAddress(draft: ContactDraft): AddressRequest | undefined {
  const { country, postalCode, city, street } = draft.address;

  const address = {
    country: country.trim(),
    postcode: postalCode.trim(),
    city: city.trim(),
    street: street.trim()
  };

  const hasAddress = Object.values(address).some(value => value.length > 0);
  return hasAddress ? address : undefined;
}