export type VisitForCart = {
  id: string;
  client: { id: string };
  services: Array<{
    service: { id: string };
    staff: { id: string } | null;
  }>;
};

export type VisitCartLine = {
  serviceId: string;
  quantity: number;
  staffId?: string;
};

export function visitToCartLines(visit: VisitForCart): VisitCartLine[] {
  return visit.services.map((s) => ({
    serviceId: s.service.id,
    quantity: 1,
    staffId: s.staff?.id,
  }));
}
