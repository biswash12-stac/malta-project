// Offers now live on the home page (the "Offers" section, GET /products?onSale=true). This route
// stays only so old links and bookmarks land there instead of on a dead page.
import { redirect } from "next/navigation";

export default function OffersPage() {
  redirect("/#offers");
}
