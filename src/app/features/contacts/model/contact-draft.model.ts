import { ContactType } from './contact-type.model';

export interface AddressDraft {
  country: string;
  postalCode: string;
  city: string;
  street: string;
}
  
export interface ContactDraft {
  type: ContactType;

  // Person
  firstName: string;
  lastName: string;

  // Company
  companyName: string;
  taxId: string;

  // Common
  displayName: string;
  bankAccountNumber: string;
  tags: string[];

  address: AddressDraft;
}

export function createContactDraft(type: ContactType = 'COMPANY'): ContactDraft {
  return {
    type,

    firstName: '',
    lastName: '',

    companyName: '',
    taxId: '',

    displayName: '',
    bankAccountNumber: '',
    tags: [],

    address: {
      country: '',
      postalCode: '',
      city: '',
      street: ''
    }
  };
}