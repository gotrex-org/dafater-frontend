import { api } from '@/lib/api';
import type { Contractor, ContractorDto, ContractorStatement, ContractorTripDto, LoadableLine, PayContractorDto, StatementQuery } from './dtos';

const qs = (q: StatementQuery) => {
  const p = new URLSearchParams();
  if (q.from) p.set('from', q.from);
  if (q.to) p.set('to', q.to);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const contractorsApi = {
  list: () => api.get<Contractor[]>('/contractors'),
  loadable: (q: { search: string; from?: string; to?: string }) =>
    api.get<LoadableLine[]>(`/contractors/loadable?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][])}`),
  create: (dto: ContractorDto) => api.post<{ id: string }>('/contractors', dto),
  update: (id: string, dto: Partial<ContractorDto>) => api.patch(`/contractors/${id}`, dto),
  remove: (id: string) => api.del(`/contractors/${id}`),
  statement: (id: string, q: StatementQuery = {}) => api.get<ContractorStatement>(`/contractors/${id}${qs(q)}`),
  addTrip: (id: string, dto: ContractorTripDto) => api.post(`/contractors/${id}/trips`, dto),
  updateTrip: (tripId: string, dto: Partial<ContractorTripDto>) => api.patch(`/contractors/trips/${tripId}`, dto),
  removeTrip: (tripId: string) => api.del(`/contractors/trips/${tripId}`),
  pay: (id: string, dto: PayContractorDto) => api.post(`/contractors/${id}/payments`, dto),
  removePayment: (txId: string) => api.del(`/contractors/payments/${txId}`),
};
