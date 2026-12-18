import { redirect } from 'next/navigation';

/** Legacy route — receiving desk replaces old GRN page */
export default function ManufacturingGrnRedirect() {
  redirect('/manufacturing/receiving');
}
