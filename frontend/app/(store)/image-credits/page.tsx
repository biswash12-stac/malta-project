import type { Metadata } from "next";

import LegalPage from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Image Credits",
  description: "Sources and licences of the product photos used in our grocery shop.",
  alternates: { canonical: "/image-credits" },
};

// Images used under an open licence. Keep in step with seed data/image-collection/images.md.
const CC_BY_SA_3 = { licence: "CC BY-SA 3.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/" };
const OPEN_LICENCE_IMAGES = [
  { product: "7UP Zero 1.5L", author: "municorn-calorie-counter-app, Open Food Facts", source: "https://world.openfoodfacts.org/product/7310070006073", ...CC_BY_SA_3 },
  { product: "Sprite 1.5L", author: "kubolson, Open Food Facts", source: "https://world.openfoodfacts.org/product/5000112651904", ...CC_BY_SA_3 },
  { product: "Raffaello 40g", author: "zeynepozturk11, Open Food Facts", source: "https://world.openfoodfacts.org/product/5413548040639", ...CC_BY_SA_3 },
  { product: "Red Bull 250ml", author: "martepato, Open Food Facts", source: "https://world.openfoodfacts.org/product/90162602", ...CC_BY_SA_3 },
  {
    product: "Paprika powder",
    author: "Gnu-Bricoleur, Wikimedia Commons",
    source: "https://commons.wikimedia.org/wiki/File:Sppon_of_Paprika.jpg",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  },
  {
    product: "Ragi flour",
    author: "Medhi jyoti, Wikimedia Commons",
    source: "https://commons.wikimedia.org/wiki/File:Ragi_millet_flour.jpg",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
];

export default function ImageCreditsPage() {
  return (
    <LegalPage title="Image Credits" updated="1 December 2026">
      <p>The photos below are used under an open licence, with thanks to their authors.</p>

      <h2>Used under an open licence</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-[#1F1A14]">
              <th className="py-2 pr-4 font-semibold">Product</th>
              <th className="py-2 pr-4 font-semibold">Photo by</th>
              <th className="py-2 font-semibold">Licence</th>
            </tr>
          </thead>
          <tbody>
            {OPEN_LICENCE_IMAGES.map((img) => (
              <tr key={img.source} className="border-b border-gray-100">
                <td className="py-2 pr-4">{img.product}</td>
                <td className="py-2 pr-4">
                  <a href={img.source} rel="noopener noreferrer" target="_blank">
                    {img.author}
                  </a>
                </td>
                <td className="py-2">
                  <a href={img.licenceUrl} rel="noopener noreferrer" target="_blank">
                    {img.licence}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Trademarks</h2>
      <p>
        Product names, logos and packaging shown in photos are trademarks of their respective owners, shown only to identify the
        products we sell.
      </p>
    </LegalPage>
  );
}
