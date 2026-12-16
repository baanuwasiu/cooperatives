import { getAppSettings } from "@/shared/services/appSettings";

type ExportReportPdfOptions = {
  element: HTMLElement | null;
  title: string;
  subtitle: string;
  filename: string;
  orientation?: "portrait" | "landscape";
};

/**
 * Render the current report body into an A4 PDF.
 *
 * html2pdf is loaded on demand so the main bundle only carries the loader. The
 * organization name is included as a report letterhead when it is configured.
 */
export async function exportReportPdf({
  element,
  title,
  subtitle,
  filename,
  orientation = "portrait",
}: ExportReportPdfOptions) {
  if (!element) throw new Error("The report is not ready to export yet.");
  const { default: html2pdf } = await import("html2pdf.js");
  const settings = await getAppSettings().catch(() => null);
  const organisation = settings?.organisation_full_name || settings?.organisation_name || "";

  const wrapper = document.createElement("div");
  wrapper.style.background = "#ffffff";
  wrapper.style.color = "#111827";
  wrapper.style.padding = "12px";
  wrapper.style.fontFamily = '"IBM Plex Sans", Arial, sans-serif';

  if (organisation) {
    const letterhead = document.createElement("p");
    letterhead.textContent = organisation;
    letterhead.style.margin = "0 0 4px";
    letterhead.style.textAlign = "center";
    letterhead.style.fontSize = "14px";
    letterhead.style.fontWeight = "700";
    letterhead.style.textTransform = "uppercase";
    letterhead.style.letterSpacing = "0.03em";
    wrapper.appendChild(letterhead);
  }

  const heading = document.createElement("h1");
  heading.textContent = title;
  heading.style.margin = organisation ? "0" : "0 0 2px";
  heading.style.textAlign = "center";
  heading.style.fontFamily = '"Libre Baskerville", Georgia, serif';
  heading.style.fontSize = "18px";
  wrapper.appendChild(heading);

  const period = document.createElement("p");
  period.textContent = subtitle;
  period.style.margin = "4px 0 14px";
  period.style.textAlign = "center";
  period.style.fontSize = "10px";
  period.style.color = "#4b5563";
  wrapper.appendChild(period);

  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".no-print, .no-pdf").forEach((node) => node.remove());
  clone.querySelectorAll<HTMLElement>(".overflow-x-auto, .overflow-auto").forEach((node) => {
    node.style.overflow = "visible";
  });
  wrapper.appendChild(clone);

  await html2pdf()
    .from(wrapper)
    .set({
      margin: 10,
      filename,
      image: { type: "jpeg", quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: "mm", format: "a4", orientation },
      pagebreak: { mode: ["avoid-all", "css"] },
    })
    .save();
}
