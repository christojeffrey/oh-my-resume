import type { Resume } from "@/types/resume";
import { markdownService } from "@/utils/markdown";
import { applyPagination, createStyledContainer, getResumeStyles } from "../utils/pagination";

/**
 * Handles printing of the resume by rendering data into a new browser window.
 * Uses window.open() instead of a hidden iframe because mobile browsers do not
 * honour iframe.contentWindow.print() — they fall back to printing the parent
 * page (the screen) instead of the iframe's document.
 */
export const printResume = (resumeData: Resume, title: string) => {
  // window.open() must be called synchronously inside the user-gesture handler
  // (the click event) so mobile browsers allow it without treating it as a popup.
  const printWindow = window.open("", "_blank");

  if (!printWindow) {
    console.error("Cannot print: popup was blocked");
    return;
  }

  const contentWindow = printWindow;
  const contentDocument = printWindow.document;

  // Set the title for the print job
  contentDocument.title = title;

  // Render the resume HTML
  const resumeHtml = markdownService.renderResume(resumeData.markdown);

  // Generate CSS using shared utility
  const css = getResumeStyles(resumeData.configuration, resumeData.customCss);

  // Create a styled container with CSS applied (ensures measurements match Preview)
  const { container: tempContainer } = createStyledContainer(
    resumeData.configuration,
    resumeData.customCss
  );

  // Add content wrapper for pagination
  const contentWrapper = document.createElement("div");
  tempContainer.appendChild(contentWrapper);

  // Apply shared pagination logic
  applyPagination(contentWrapper, resumeHtml, resumeData.configuration);

  // Get the paginated HTML
  const paginatedHtml = contentWrapper.innerHTML;

  // Clean up temp container
  document.body.removeChild(tempContainer);

  // Build the complete HTML document
  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${title}</title>
        <style>
          @page {
            margin: 0;
            size: ${resumeData.configuration.paper};
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: white;
            width: 100%;
            height: 100%;
          }
          /* Ensure pages break correctly */
          [data-scope="react-smart-pages"][data-part="page"] {
            break-after: page;
            page-break-after: always;
            break-inside: avoid;
            page-break-inside: avoid;

            /* Crucial for preventing blank pages */
            display: block !important;
            overflow: hidden !important;
            height: 100% !important; /* Force exact fit */
            max-height: 100% !important;

            margin: 0 !important;
            box-shadow: none !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          /* Hide the last page break */
          [data-scope="react-smart-pages"][data-part="page"]:last-child {
            break-after: auto;
            page-break-after: auto;
            margin-bottom: 0 !important;
          }
        </style>
        <style>${css}</style>
      </head>
      <body>
        ${paginatedHtml}
      </body>
    </html>
  `;

  // Open the document to write
  contentDocument.open();
  contentDocument.write(html);
  contentDocument.close();

  // Wait for content to load before printing
  const finish = () => {
    try {
      contentWindow.focus();
      contentWindow.print();
    } catch (e) {
      console.error("Print failed", e);
    } finally {
      // Close the window after the print dialog is dismissed.
      // The timeout gives the browser time to spool the job before we close.
      setTimeout(() => {
        contentWindow.close();
      }, 1000);
    }
  };

  if (contentDocument.readyState === "complete") {
    finish();
  } else {
    contentWindow.onload = finish;
  }
};
