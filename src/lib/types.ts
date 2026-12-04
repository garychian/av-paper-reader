export type Paper = {
  id: string;
  title: string;
  title_zh: string;
  authors: string;
  year: number;
  date: string;
  venue: string;
  arxiv_id: string;
  abs_url: string;
  pdf_url: string;
  official_pdf_url: string;
  code_url: string;
  project_url: string;
  topic: string;
  topic_secondary: string;
  abstract: string;
  abstract_zh: string;
  summary_zh: string;
  key_idea_zh: string;
  doi: string;
  source: string;
  citationAliases?: { title: string; year: number }[];
  referenceImport?: {
    citationCount: number;
    citedBy: { paperId: string; pages: number[]; reference: string }[];
    pdfStatus: string;
    pdfNote?: string;
  };
};

export type PaperBrief = {
  id: string;
  title: string;
  title_zh: string;
  venue: string;
  date: string;
  topic: string;
};
