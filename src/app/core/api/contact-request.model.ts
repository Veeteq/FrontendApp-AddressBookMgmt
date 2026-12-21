export interface AddressRequest {
  country: string;
  postcode: string;
  city: string;
  street: string;
}

interface ContactRequest {
  address?: AddressRequest;
  displayName?: string;
  bankAccountNumber?: string;
  tags?: string[];
  contactType: 'PERSON' | 'COMPANY';
}

export interface PersonRequest extends ContactRequest {
  contactType: 'PERSON';
  firstName: string;
  lastName: string;
}

export interface CompanyRequest extends ContactRequest {
  contactType: 'COMPANY';
  companyName: string;
  taxId?: string;
}

export type CreateContactRequest = PersonRequest | CompanyRequest;

export type UpdateContactRequest = CreateContactRequest & {
  version: number;
};