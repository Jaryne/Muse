// pairings.js
// The 12 pairings (2 for each theme). They are used for the first page, for browsing themes and for Surprise me.
// Each pairing has a Bible reference, a Book of Mormon reference and one philosophy quote.
//
// - `ref` is looked up live from getBible or Open Scripture.
// - `quote.id` is the Philosophers API id of the quote. The quote lists have no author names and the wording
//   can change, so the card loads the quote by its id. `quote.authorId` is the philosopher's id for the profile.
// - `fallback` text is only shown when an API call fails, so a card is never empty. The quote fallbacks use the
//   API's own words. `work` and `year` are shown the way the API lists them. "…" marks a shortened verse.
// - `compare` and `contrast` are written by hand. They say "the scripture passage" so they work for either book,
//   and they describe the two texts without saying that one is right.
//
// The Bible text is the King James Version, and the Book of Mormon text is public domain too.

export const THEMES = [
  { id: "wisdom", name: "Wisdom", blurb: "What it means to see clearly and choose well." },
  { id: "faith", name: "Faith", blurb: "Trust, belief, and the things not yet seen." },
  { id: "morality", name: "Morality", blurb: "How we ought to treat one another." },
  { id: "knowledge", name: "Knowledge", blurb: "Learning, limits, and what knowing does to us." },
  { id: "human-nature", name: "Human Nature", blurb: "What people are, and what they might become." },
  { id: "meaning", name: "Meaning of Life", blurb: "Purpose, joy, and how we spend our days." },
];

// Guiding questions shared by every pairing in a theme.
export const THEME_PROMPTS = {
  wisdom: {
    compare: [
      "What does each text suggest a wise person does first?",
      "Where do the two texts agree about the limits of human understanding?",
      "What would each text count as evidence that someone is wise?",
    ],
    contrast: [
      "What does each text name as the source of wisdom?",
      "What does each text assume about the seeker: humble, curious, obedient, self-reliant?",
      "Which text puts more weight on practice, and which on understanding?",
    ],
  },
  faith: {
    compare: [
      "What do both texts say about holding a conviction without full proof?",
      "How does each text connect belief to the way a person lives?",
      "What words or images do the two texts share about trust?",
    ],
    contrast: [
      "How does each text relate faith to evidence and reason?",
      "Is faith something received, chosen, or built in each text?",
      "What does each text assume could go wrong with belief, or with doubt?",
    ],
  },
  morality: {
    compare: [
      "What kind of person does each text hope you will become?",
      "Where do the two texts ask for similar behavior toward other people?",
      "What role does humility or self-restraint play in each?",
    ],
    contrast: [
      "What does each text treat as the source of moral authority?",
      "Does each text judge actions by motive, rule, or result?",
      "Where might the two standards give different answers in a hard case?",
    ],
  },
  knowledge: {
    compare: [
      "What attitude does each text want a learner to bring?",
      "How does each text connect knowing with acting?",
      "What do both texts suggest about the risks or costs of knowing?",
    ],
    contrast: [
      "What does each text say knowledge is for?",
      "What does each text treat as the starting point of learning?",
      "How does each text weigh knowledge against other goods?",
    ],
  },
  "human-nature": {
    compare: [
      "What does each text say is basic or essential about being human?",
      "Where do the texts see both capacity and limitation in people?",
      "How does each text connect the individual to something larger?",
    ],
    contrast: [
      "Does each text place human difficulty within the person or in their circumstances?",
      "What does each text assume people are capable of changing?",
      "Whose perspective, divine or human, frames each description?",
    ],
  },
  meaning: {
    compare: [
      "What does each text suggest gives a life weight or direction?",
      "How does each text treat time and the choices made within it?",
      "What emotion or attitude does each text link with a well-lived life?",
    ],
    contrast: [
      "Is purpose given, discovered, or chosen in each text?",
      "What does each text assume about what happens beyond this life?",
      "How does each text move a reader from reflection to action?",
    ],
  },
};

export const PAIRINGS = [
  // ---------------------------------------------------------------- Wisdom
  {
    id: "wisdom-1",
    theme: "wisdom",
    bible: {
      ref: "James 1:5",
      translation: "kjv",
      fallback:
        "If any of you lack wisdom, let him ask of God, that giveth to all men liberally, and upbraideth not; and it shall be given him.",
    },
    bom: {
      ref: "Alma 37:35",
      fallback: "O, remember, my son, and learn wisdom in thy youth; yea, learn in thy youth to keep the commandments of God.",
    },
    quote: {
      id: "9CC6DED1-5D01-4F44-B691-346EF94F134A",
      authorId: "3F7ED55D-F092-445A-99BB-3C232FC9A132",
      author: "Socrates",
      work: "Quoted in Plato's Apology",
      year: "399 BCE",
      fallback: "What I do not know I do not think I know either",
    },
    compare:
      "Both texts start from honesty about what a person lacks. The scripture passage treats wisdom as something to ask for or learn; Socrates, as Plato reports him, treats it as refusing to claim knowledge he does not have.",
    contrast:
      "The scripture passage looks to God, and to keeping his commandments, as where wisdom comes from. Socrates looks to examining what he actually knows. Consider what each text assumes about the source of wisdom and who can supply it.",
  },
  {
    id: "wisdom-2",
    theme: "wisdom",
    bible: {
      ref: "Proverbs 4:7",
      translation: "kjv",
      fallback: "Wisdom is the principal thing; therefore get wisdom: and with all thy getting get understanding.",
    },
    bom: {
      ref: "Alma 37:37",
      fallback: "Counsel with the Lord in all thy doings, and he will direct thee for good…",
    },
    quote: {
      id: "14DD7C53-B341-4088-A14D-A76AB31B6C61",
      authorId: "410D7B25-4F70-4346-A01A-CA556498FFFE",
      author: "Heraclitus",
      work: "Fragments",
      year: "",
      fallback: "Though wisdom is common, yet the many live as if they had a wisdom of their own.",
    },
    compare:
      "Both texts treat wisdom as larger than one person's opinion. The scripture passage tells the reader to get understanding or to seek counsel; Heraclitus says wisdom is shared by everyone, yet most people overlook it.",
    contrast:
      "The scripture passage speaks to someone who can obtain wisdom by seeking it. Heraclitus describes a wisdom already available to all that most people ignore while trusting their own. Consider whether each text locates the problem in lacking wisdom or in not listening for it.",
  },

  // ----------------------------------------------------------------- Faith
  {
    id: "faith-1",
    theme: "faith",
    bible: {
      ref: "Hebrews 11:1",
      translation: "kjv",
      fallback: "Now faith is the substance of things hoped for, the evidence of things not seen.",
    },
    bom: {
      ref: "Alma 32:21",
      fallback:
        "And now as I said concerning faith—faith is not to have a perfect knowledge of things; therefore if ye have faith ye hope for things which are not seen, which are true.",
    },
    quote: {
      id: "8D11B232-F26F-4C3D-9E51-E4C512F75A42",
      authorId: "6B723679-7DB0-47FB-8A19-EBDD7C812DE8",
      author: "Augustine of Hippo",
      work: "De Libero Arbitrio",
      year: "395 CE",
      fallback: "If there is something more excellent than the truth, then that is God; if not, then truth itself is God.",
    },
    compare:
      "Both texts tie belief to what is true. The scripture passage describes faith as hope in things not yet seen; Augustine reasons from truth toward God, arguing that nothing ranks above it.",
    contrast:
      "The scripture passage describes faith as trust that reaches past what can be seen. Augustine builds an argument: if nothing is higher than truth, then truth and God are the same. Consider whether each text arrives at God through trust or through reasoning.",
  },
  {
    id: "faith-2",
    theme: "faith",
    bible: {
      ref: "2 Corinthians 5:7",
      translation: "kjv",
      fallback: "(For we walk by faith, not by sight:)",
    },
    bom: {
      ref: "Ether 12:6",
      fallback:
        "…faith is things which are hoped for and not seen; wherefore, dispute not because ye see not, for ye receive no witness until after the trial of your faith.",
    },
    quote: {
      id: "711932FE-72F3-4CDB-B930-74CF70A20BFE",
      authorId: "C3897DE8-3A6B-456E-9CEE-387FC96C738C",
      author: "Michel de Montaigne",
      work: "Essais",
      year: "1595",
      fallback: "Que sais-je? (What know I?)",
    },
    compare:
      "Both texts are modest about what a person can be sure of. The scripture passage says faith moves ahead of sight; Montaigne's motto, \u201CWhat do I know?\u201D, asks how much anyone really knows.",
    contrast:
      "The scripture passage answers the lack of certainty with trust, and says what comes from acting on it. Montaigne leaves the question open and treats doubt as a way of thinking. Consider what each text asks a reader to do while certainty is missing.",
  },

  // -------------------------------------------------------------- Morality
  {
    id: "morality-1",
    theme: "morality",
    bible: {
      ref: "Micah 6:8",
      translation: "kjv",
      fallback:
        "He hath shewed thee, O man, what is good; and what doth the LORD require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?",
    },
    bom: {
      ref: "Mosiah 2:17",
      fallback: "…when ye are in the service of your fellow beings ye are only in the service of your God.",
    },
    quote: {
      id: "57D61D6A-DC05-47B9-B726-5DA875680F34",
      authorId: "9167C1C4-D3E7-4081-B3F8-00371397B356",
      author: "Marcus Aurelius",
      work: "Meditations",
      year: "180 CE",
      fallback: "Waste no more time arguing what a good man should be. Be one.",
    },
    compare:
      "Both texts push the reader from talking about goodness toward doing it. The scripture passage names what is asked of a person, such as justice, mercy, humility, or service; Marcus Aurelius tells himself to stop debating what a good man should be and be one.",
    contrast:
      "The scripture passage grounds what it asks in a relationship with God, or in serving him through other people. Marcus Aurelius is writing a reminder to himself, and the line gives no reason beyond the instruction. Consider what each text treats as the reason to be good.",
  },
  {
    id: "morality-2",
    theme: "morality",
    bible: {
      ref: "Matthew 7:12",
      translation: "kjv",
      fallback:
        "Therefore all things whatsoever ye would that men should do to you, do ye even so to them: for this is the law and the prophets.",
    },
    bom: {
      ref: "Mosiah 4:13",
      fallback:
        "…ye will not have a mind to injure one another, but to live peaceably, and to render to every man according to that which is his due.",
    },
    quote: {
      id: "66D4D760-2A50-45C7-977B-13757DC43701",
      authorId: "8D0D5B08-94A1-401D-AF81-25377AEE86DA",
      author: "Immanuel Kant",
      work: "Groundwork of the Metaphysics of Morals",
      year: "1785",
      fallback: "I ought never to act except in such a way that I could also will that my maxim should become a universal law.",
    },
    compare:
      "Each text tests an action by looking past your own position. The scripture passage asks how you would want to be treated, or what each person is owed; Kant asks whether you could will that everyone act as you do.",
    contrast:
      "The scripture passage's standard is relational: it points to other people and to what they are owed. Kant's is formal: it tests the principle behind an act, whoever is involved. Consider a case where the two tests might give different answers.",
  },

  // ------------------------------------------------------------- Knowledge
  {
    id: "knowledge-1",
    theme: "knowledge",
    bible: {
      ref: "Proverbs 1:7",
      translation: "kjv",
      fallback: "The fear of the LORD is the beginning of knowledge: but fools despise wisdom and instruction.",
    },
    bom: {
      ref: "2 Nephi 9:29",
      fallback: "…But to be learned is good if they hearken unto the counsels of God.",
    },
    quote: {
      id: "90690B47-8222-4DE5-86A7-11104D673290",
      authorId: "FA2E9B06-057A-44A6-AD55-0771949584D3",
      author: "Bertrand Russell",
      work: "Why Men Fight",
      year: "1917",
      fallback: "Men fear thought as they fear nothing else on earth – more than ruin, more even than death.",
    },
    compare:
      "Both texts are about the attitude a learner brings. The scripture passage ties learning to reverence toward God and heeding his counsel; Russell warns about a fear that keeps people from thinking at all.",
    contrast:
      "The scripture passage treats reverence toward God as the footing for learning. Russell treats a different fear, the fear of thinking for oneself, as what keeps people from it. Consider whether those two kinds of fear are related or opposed.",
  },
  {
    id: "knowledge-2",
    theme: "knowledge",
    bible: {
      ref: "Ecclesiastes 1:18",
      translation: "kjv",
      fallback: "For in much wisdom is much grief: and he that increaseth knowledge increaseth sorrow.",
    },
    bom: {
      ref: "2 Nephi 28:30",
      fallback:
        "…I will give unto the children of men line upon line, precept upon precept, here a little and there a little…",
    },
    quote: {
      id: "9EE8BE15-4C1E-426A-8AF4-0471A39DAC95",
      authorId: "3569A488-D7FE-4C58-BB4F-50AACF2A0FBA",
      author: "W. E. B. Du Bois",
      work: "The Study of the Negro Problems",
      year: "1898",
      fallback: "There is but one coward on earth, and that is the coward that dare not know.",
    },
    compare:
      "Both texts take seriously what knowing costs and requires. The scripture passage speaks of knowledge that comes with sorrow, or that arrives step by step; Du Bois names refusing to know as the one real cowardice.",
    contrast:
      "The scripture passage describes what knowledge does to the person who gains it, or how it is given over time. Du Bois describes the courage it takes to look for it at all. Consider whether the texts disagree about whether knowing is worth its cost, or simply look at different moments in learning.",
  },

  // ----------------------------------------------------------- Human Nature
  {
    id: "human-nature-1",
    theme: "human-nature",
    bible: {
      ref: "Genesis 1:27",
      translation: "kjv",
      fallback:
        "So God created man in his own image, in the image of God created he him; male and female created he them.",
    },
    bom: {
      ref: "2 Nephi 2:27",
      fallback:
        "Wherefore, men are free according to the flesh; and all things are given them which are expedient unto man…",
    },
    quote: {
      id: "9AAD356A-2C14-4327-8998-BE47E3924F65",
      authorId: "29CAB993-0821-4680-B05C-3DD5892EEC55",
      author: "Aristotle",
      work: "Politics",
      year: "",
      fallback: "Man is by nature a political animal.",
    },
    compare:
      "Each text describes something basic about what humans are. The scripture passage speaks of being made in God's image or of being free to choose; Aristotle calls people social, political beings.",
    contrast:
      "The scripture passage describes human nature through origin and relationship to God, while Aristotle describes it through life in a community. Consider what each text treats as most essential about being human.",
  },
  {
    id: "human-nature-2",
    theme: "human-nature",
    bible: {
      ref: "Romans 7:19",
      translation: "kjv",
      fallback: "For the good that I would I do not: but the evil which I would not, that I do.",
    },
    bom: {
      ref: "Mosiah 3:19",
      fallback:
        "…the natural man is an enemy to God, and has been from the fall of Adam, and will be, forever and ever, unless he yields to the enticings of the Holy Spirit…",
    },
    quote: {
      id: "23E0F281-30B4-4AD0-AAB5-257C041103A0",
      authorId: "CCC2816D-0CB9-44F4-98C9-CAE66F2EACD3",
      author: "Mary Wollstonecraft",
      work: "A Vindication of the Rights of Men",
      year: "1790",
      fallback: "No man chooses evil because it is evil; he only mistakes it for happiness, the good he seeks.",
    },
    compare:
      "Both texts ask why people do wrong. The scripture passage describes a gap between what a person wants and what they do, or a nature that has to be changed; Wollstonecraft says no one chooses evil for its own sake.",
    contrast:
      "The scripture passage treats the difficulty as a divided will, or a nature at odds with God. Wollstonecraft treats wrongdoing as a mistaken judgment about what is good. Consider what would help in each case: a changed will, or a clearer view of the good.",
  },

  // --------------------------------------------------------------- Meaning
  {
    id: "meaning-1",
    theme: "meaning",
    bible: {
      ref: "Ecclesiastes 12:13",
      translation: "kjv",
      fallback:
        "Let us hear the conclusion of the whole matter: Fear God, and keep his commandments: for this is the whole duty of man.",
    },
    bom: {
      ref: "2 Nephi 2:25",
      fallback: "Adam fell that men might be; and men are, that they might have joy.",
    },
    quote: {
      id: "7375F2B2-B2A6-4151-BE5E-63B0105D5EC5",
      authorId: "5C4140C8-E55F-42D3-A1A6-952D31F524F9",
      author: "Jean-Paul Sartre",
      work: "Being and Nothingness",
      year: "1943",
      fallback:
        "Life has no meaning a priori … It is up to you to give it a meaning, and value is nothing but the meaning that you choose.",
    },
    compare:
      "Both texts treat meaning as something a person has to take up. The scripture passage names what a life is for, such as duty or joy; Sartre says the meaning of a life is whatever the person chooses.",
    contrast:
      "The scripture passage says purpose is given: it comes from God, and a person follows or receives it. Sartre says no meaning is waiting in advance, and a person makes it by choosing. Consider whether purpose is found or made in each text.",
  },
  {
    id: "meaning-2",
    theme: "meaning",
    bible: {
      ref: "John 10:10",
      translation: "kjv",
      fallback: "…I am come that they might have life, and that they might have it more abundantly.",
    },
    bom: {
      ref: "Alma 34:32",
      fallback:
        "For behold, this life is the time for men to prepare to meet God; yea, behold the day of this life is the day for men to perform their labors.",
    },
    quote: {
      id: "36E83588-0DFE-4371-9571-1C405ABBD75B",
      authorId: "93D94133-3DC0-42B9-A212-4348EC053CF3",
      author: "Baruch Spinoza",
      work: "Ethics",
      year: "1677",
      fallback: "A free man thinks of death least of all things; and his wisdom is a meditation not of death but of life.",
    },
    compare:
      "Both texts put the weight on living. The scripture passage speaks of life lived fully, or used well; Spinoza says wisdom is a study of life, not of death.",
    contrast:
      "The scripture passage frames this life in relation to God, as abundant life or as time to prepare to meet him. Spinoza asks the reader to stop dwelling on death and attend to living. Consider whether looking beyond this life changes how each text values the life in front of you.",
  },
];

export function pairingsForTheme(themeId) {
  return PAIRINGS.filter((p) => p.theme === themeId);
}

export function getPairing(id) {
  return PAIRINGS.find((p) => p.id === id) || null;
}

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || null;
}
