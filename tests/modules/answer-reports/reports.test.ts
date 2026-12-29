import { describe, expect, it } from "vitest";
import {
  addressesTheAnswersCited,
  citedPagesCheckedForTheBrand,
} from "../../../src/modules/answer-reports/cited-pages.js";
import { sitesTheAnswersCited } from "../../../src/modules/answer-reports/cited-sites.js";
import { namesInTheAnswers } from "../../../src/modules/answer-reports/names.js";
import {
  searchesAsAQuestionFile,
  searchesTheAssistantsRan,
  wordsAddedToTheSearches,
} from "../../../src/modules/answer-reports/searches.js";
import { AnswerReportSchema } from "../../../src/modules/answer-reports/schema.js";
import { reportOnAnswers } from "../../../src/modules/answer-reports/service.js";
import {
  answerReportAsText,
  citedPagesAsText,
  citedSitesAsText,
  namesAsText,
  searchesAsText,
} from "../../../src/modules/answer-reports/text.js";
import { questionsIn } from "../../../src/modules/question-bank/questions.js";
import type { SavedPageType } from "../../../src/modules/site-capture/schema.js";
import { answerWith } from "../../helpers/answers.js";

const brand = { name: "Acme", site: "acme.example" };

describe("a report on saved answers", () => {
  const answers = [
    answerWith({
      answer: "Acme and Bolt.",
      citedUrls: ["https://acme.example/"],
    }),
    answerWith({ run: 2, searches: ["office cleaning reviews"] }),
    answerWith({ run: 3, status: "failed", answer: "", error: "busy" }),
    answerWith({ collectedThrough: "app", webSearch: null, answer: "Acme." }),
    answerWith({ wayOfAsking: "controlled", pageSet: "with the page" }),
  ];

  it("counts API answers and app answers apart, and leaves controlled answers out of the names", () => {
    const report = reportOnAnswers({
      wave: "2026-12-16",
      answers,
      brand,
      lists: { otherNames: ["Bolt"] },
    });
    expect(report).toMatchObject({
      wave: "2026-12-16",
      brand,
      answersAnswered: 4,
      answersThatFailed: 1,
      searches: [{ search: "office cleaning reviews", timesRun: 1 }],
    });
    expect(report.rates).toHaveLength(3);
    expect(
      report.liveAnswersByHowTheyWereCollected.map((collected) => [
        collected.collectedThrough,
        collected.names.answersCounted,
      ]),
    ).toEqual([
      ["api", 2],
      ["app", 1],
    ]);
    expect(report.pagesBesideAnswers).toBeUndefined();
    expect(report.citedPages).toBeUndefined();
    expect(AnswerReportSchema.safeParse(report).success).toBe(true);
  });

  it("reads as headed sections", () => {
    const text = answerReportAsText(
      reportOnAnswers({ wave: "2026-12-16", answers, brand }),
    );
    expect(text).toContain("# Answers about Acme in wave 2026-12-16");
    expect(text).toContain("4 answers were collected and 1 calls failed.");
    expect(text).toContain("## Acme beside the other names\n");
    expect(text).toContain(
      "## Acme beside the other names, in answers copied from an app",
    );
  });
});

describe("the brand beside the other names", () => {
  const answers = [
    answerWith({ answer: "Bolt and Acme both clean offices." }),
    answerWith({ answer: "Bolt is the usual pick." }),
    answerWith({ answer: "Try Bolt, or Crest Inc. for schools." }),
    answerWith({ status: "failed", answer: "", error: "busy" }),
  ];

  it("counts the answers that named each one, most named first", () => {
    expect(
      namesInTheAnswers(answers, brand, ["Crest Inc.", "Bolt", "acme"]),
    ).toEqual({
      answersCounted: 3,
      names: [
        {
          name: "Bolt",
          isTheBrand: false,
          answersThatNamedIt: 3,
          shareOfAnswers: 1,
        },
        {
          name: "Acme",
          isTheBrand: true,
          answersThatNamedIt: 1,
          shareOfAnswers: 1 / 3,
        },
        {
          name: "Crest Inc.",
          isTheBrand: false,
          answersThatNamedIt: 1,
          shareOfAnswers: 1 / 3,
        },
      ],
    });
  });

  it("reads as a list, and says when no other names were given", () => {
    expect(namesAsText(namesInTheAnswers(answers, brand, ["Bolt"]))).toBe(
      "Counted over 3 answers.\n- Bolt: named in 3 of 3 answers (100%)\n- Acme, the brand: named in 1 of 3 answers (33%)",
    );
    expect(namesAsText(namesInTheAnswers(answers, brand, []))).toContain(
      "No other names were given to look for.",
    );
  });
});

describe("the sites the answers cited", () => {
  const answers = [
    answerWith({
      citedUrls: [
        "https://www.acme.example/dallas",
        "https://lists.example/a",
        "https://lists.example/b",
      ],
    }),
    answerWith({
      citedUrls: ["https://dallas.lists.example/c", "https://news.example/x"],
    }),
    answerWith({ citedUrls: [] }),
  ];
  const cited = sitesTheAnswersCited(answers, brand, {
    "list site": ["lists.example"],
  });

  it("are counted once per answer and grouped by the types the user gave", () => {
    expect(cited.answersCounted).toBe(3);
    expect(cited.types).toEqual([
      {
        type: "list site",
        sites: 2,
        answersThatCitedIt: 2,
        shareOfAnswers: 2 / 3,
      },
      {
        type: "no type given",
        sites: 1,
        answersThatCitedIt: 1,
        shareOfAnswers: 1 / 3,
      },
      {
        type: "the brand's site",
        sites: 1,
        answersThatCitedIt: 1,
        shareOfAnswers: 1 / 3,
      },
    ]);
    expect(cited.sites.map((site) => [site.site, site.type])).toEqual([
      ["acme.example", "the brand's site"],
      ["dallas.lists.example", "list site"],
      ["lists.example", "list site"],
      ["news.example", "no type given"],
    ]);
  });

  it("read as two lists", () => {
    expect(citedSitesAsText(cited)).toContain(
      "- list site: 2 sites, cited in 2 of 3 answers (67%)",
    );
    expect(citedSitesAsText(cited)).toContain(
      "- no type given: 1 site, cited in 1 of 3 answers (33%)",
    );
    expect(citedSitesAsText(cited)).toContain(
      "- acme.example (the brand's site): cited in 1 of 3 answers (33%)",
    );
    expect(citedSitesAsText(sitesTheAnswersCited([], brand, {}))).toBe(
      "No answer cited a site.",
    );
  });

  it("are cut to the first twenty in the text", () => {
    const manySites = sitesTheAnswersCited(
      [
        answerWith({
          citedUrls: Array.from(
            { length: 25 },
            (_, index) => `https://site-${index}.example/`,
          ),
        }),
      ],
      brand,
      {},
    );
    expect(citedSitesAsText(manySites)).toContain("- and 5 more sites");
  });
});

describe("the searches the assistants ran", () => {
  const answers = [
    answerWith({
      searches: ["Office cleaning Dallas reviews", "insured cleaners dallas"],
    }),
    answerWith({ searches: ["office cleaning dallas reviews "] }),
  ];

  it("are counted, most frequent first", () => {
    expect(searchesTheAssistantsRan(answers)).toEqual([
      { search: "office cleaning dallas reviews", timesRun: 2 },
      { search: "insured cleaners dallas", timesRun: 1 },
    ]);
  });

  it("show the words the question did not have", () => {
    expect(wordsAddedToTheSearches(answers)).toEqual([
      { word: "cleaning", searches: 2 },
      { word: "reviews", searches: 2 },
      { word: "cleaners", searches: 1 },
      { word: "insured", searches: 1 },
    ]);
  });

  it("become a question file the questions command can read", () => {
    const questionFile = searchesAsAQuestionFile(answers, "2026-12-16");
    expect(questionFile).toContain(
      "# Searches the assistants ran in wave 2026-12-16",
    );
    expect(questionsIn(questionFile)).toEqual([
      "office cleaning dallas reviews",
      "insured cleaners dallas",
    ]);
  });

  it("read as two lists", () => {
    const text = searchesAsText(
      searchesTheAssistantsRan(answers),
      wordsAddedToTheSearches(answers),
    );
    expect(text).toContain("Searches recorded: 3, of which 2 are different.");
    expect(text).toContain("- reviews: in 2 searches");
    expect(text).toContain("- insured: in 1 search");
    expect(text).toContain('- "insured cleaners dallas": 1 time');
    expect(searchesAsText([], [])).toBe("No searches were recorded.");
  });
});

describe("the pages the answers cited", () => {
  const answers = [
    answerWith({
      citedUrls: [
        "https://lists.example/best?utm_source=assistant#:~:text=Bolt",
        "https://acme.example/dallas",
      ],
    }),
    answerWith({
      citedUrls: ["https://lists.example/best", "https://news.example/story"],
    }),
    answerWith({ citedUrls: ["not an address"] }),
  ];
  const savedPage = (url: string, readableText: string) =>
    ({
      url,
      capturedAt: "2026-12-16T10:00:00.000Z",
      snapshot: { readableText },
      audit: { rawData: { title: "A page" }, overallScore: 71, grade: "C-" },
    }) as unknown as SavedPageType;

  it("are listed once each without tracking parts, most cited first", () => {
    expect(addressesTheAnswersCited(answers)).toEqual([
      "https://lists.example/best",
      "https://acme.example/dallas",
      "https://news.example/story",
    ]);
  });

  it("are checked for the brand when they are on other sites", () => {
    const checked = citedPagesCheckedForTheBrand(
      answers,
      [
        savedPage("https://lists.example/best", "Bolt, Crest and Acme."),
        savedPage("https://news.example/story", "Bolt opened a new office."),
        savedPage("https://acme.example/dallas", "Acme cleans offices."),
        savedPage("https://other.example/not-cited", "Acme."),
      ],
      brand,
    );
    expect(checked).toMatchObject({
      pagesCited: 3,
      pagesSaved: 3,
      pagesOnOtherSites: 2,
      pagesOnOtherSitesThatMentionTheBrand: 1,
    });
    expect(checked.pagesOnOtherSitesMostCitedFirst).toEqual([
      {
        url: "https://lists.example/best",
        title: "A page",
        score: 71,
        grade: "C-",
        answersThatCitedIt: 2,
        mentionsTheBrand: true,
      },
      {
        url: "https://news.example/story",
        title: "A page",
        score: 71,
        grade: "C-",
        answersThatCitedIt: 1,
        mentionsTheBrand: false,
      },
    ]);
    expect(citedPagesAsText(checked, brand)).toBe(
      [
        "Pages cited: 3. Pages saved: 3. Of the saved pages, 2 are on other sites, and Acme is mentioned on 1 of them.",
        "Pages on other sites cited most often:",
        "- https://lists.example/best (cited in 2 answers, scored 71/100): mentions Acme",
        "- https://news.example/story (cited in 1 answer, scored 71/100): does not mention Acme",
      ].join("\n"),
    );
  });
});
