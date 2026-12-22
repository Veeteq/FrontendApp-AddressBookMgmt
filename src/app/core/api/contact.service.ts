import { HttpClient, HttpParams } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { ContactItem } from "../../features/contacts/model/contact.model";
import { ContactsResponse } from "../../features/contacts/model/contacts-response.model";
import { ConfigService } from "../config.service";
import { CreateContactRequest, UpdateContactRequest } from "./contact-request.model";

export interface ContactPageRequest {
  pageNumber: number;
  pageSize: number;
  orderBy?: string;
  orderDirection?: 'ASC' | 'DESC';
}

@Injectable({
  providedIn: 'root',
})
export class ContactService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private readonly contactsUrl = `${this.config.addressbookApiUrl}/contacts`;

  getContacts(request: ContactPageRequest): Observable<ContactsResponse> {
    let params = new HttpParams()
      .set('pageNumber', request.pageNumber)
      .set('pageSize', request.pageSize);

    if (request.orderBy) {
      params = params.set('orderBy', request.orderBy);
    }

    if (request.orderDirection) {
      params = params.set('orderDirection', request.orderDirection);
    }

    return this.http.get<ContactsResponse>(this.contactsUrl, { params });
  }

  getContact(id: number): Observable<ContactItem> {
    return this.http.get<ContactItem>(`${this.contactsUrl}/${id}`);
  }

  searchContacts(searchText: string): Observable<ContactItem[]> {
    let params = new HttpParams().set('searchText', searchText);

    return this.http.get<ContactItem[]>(`${this.contactsUrl}/search`, { params });
  }

  create(request: CreateContactRequest): Observable<ContactItem> {
    return this.http.post<ContactItem>(`${this.contactsUrl}`, request);
  }

  update(id: number, request: UpdateContactRequest): Observable<ContactItem> {
    return this.http.put<ContactItem>(`${this.contactsUrl}/${id}`, request);
  }

  delete(id: number): Observable<any> {
    return this.http.delete<ContactItem>(`${this.contactsUrl}/${id}`);
  }
}