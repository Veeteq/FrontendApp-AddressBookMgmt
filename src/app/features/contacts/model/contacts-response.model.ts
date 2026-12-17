import { ContactItem } from './contact.model';

export interface ContactsResponse {
  pageSize: number;
  totalItems: number;
  totalPages: number;
  currentPage: number;
  data: ContactItem[];
}