export type ContactType = 'person' | 'company';

export interface Address {
  country: string;
  postcode?: string;
  city: string;
  street?: string;
}

export interface Contact {
  id?: number;
  contactType: ContactType;
  displayName?: string;
  bankAccountNumber?: string;
  address?: Address;
  tags?: string[];
  version?: number;
}

export interface PersonContact extends Contact {
  contactType: 'person';
  firstName: string;
  lastName: string;
}

export interface CompanyContact extends Contact {
  contactType: 'company';
  companyName: string;
  taxId?: string;
}

export type ContactItem = PersonContact | CompanyContact;