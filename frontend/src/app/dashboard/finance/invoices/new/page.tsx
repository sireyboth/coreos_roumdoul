import { InvoiceList } from "@/components/dashboard/finance/invoice-list";

/** A direct link to writing a new invoice: the list with its window open. */
export default function NewInvoicePage() {
  return <InvoiceList adding />;
}
