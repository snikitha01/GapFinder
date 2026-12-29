/**
 * GapFinder — Deterministic Rule-Based Analysis Engine
 *
 * Analyses informal client project requests without inventing information.
 * Every Confirmed and Unclear finding is traceable to an exact quote and
 * character span in the original message. Missing dimensions are explicitly
 * marked "To be confirmed".
 */
(function (global) {
  'use strict';

  const VAGUE_RULES = [
    {
      pattern: /\bmodern\b/gi,
      label: 'Vague design term: "modern"',
      category: 'Design Expectations',
      priority: 'medium',
      explanation: '"Modern" is subjective and can mean minimalist editorial, bold brutalist, or classic corporate.',
      question: 'What visual style or reference websites best represent what you mean by "modern"?'
    },
    {
      pattern: /\bsimple\b/gi,
      label: 'Vague scope/design term: "simple"',
      category: 'Scope & Design',
      priority: 'medium',
      explanation: '"Simple" does not specify whether they mean minimal visual styling, few pages, or limited functionality.',
      question: 'When you say "simple", do you mean a minimal visual design, a small number of pages, or limited interactive features?'
    },
    {
      pattern: /\bclean\b/gi,
      label: 'Vague design term: "clean"',
      category: 'Design Expectations',
      priority: 'medium',
      explanation: '"Clean" is a subjective aesthetic preference that needs visual references or layout boundaries.',
      question: 'Could you share 2–3 websites whose "clean" look and layout you would like to use as inspiration?'
    },
    {
      pattern: /\battractive\b/gi,
      label: 'Vague design term: "attractive"',
      category: 'Design Expectations',
      priority: 'medium',
      explanation: '"Attractive" is subjective and depends on brand identity and target audience.',
      question: 'What kind of look and feel do you find attractive for your target customers?'
    },
    {
      pattern: /\bquickly\b/gi,
      label: 'Vague timeline: "quickly"',
      category: 'Timeline & Deadline',
      priority: 'high',
      explanation: '"Quickly" is not an actionable deadline—it could mean 3 days, 2 weeks, or 1 month.',
      question: 'What is your expected project completion date or target launch window?'
    },
    {
      pattern: /\baffordable\b/gi,
      label: 'Vague budget term: "affordable"',
      category: 'Budget',
      priority: 'high',
      explanation: '"Affordable" varies drastically between clients and gives no usable budget range.',
      question: 'What budget range have you allocated for this project?'
    },
    {
      pattern: /\buser[- ]friendly\b/gi,
      label: 'Vague UX term: "user-friendly"',
      category: 'Usability & UX',
      priority: 'medium',
      explanation: '"User-friendly" does not specify accessibility needs, user flows, or device priorities.',
      question: 'Are there specific user flows, accessibility standards, or ease-of-use priorities we should focus on?'
    },
    {
      pattern: /\blater\b/gi,
      label: 'Deferred dependency: "later"',
      category: 'Timeline & Assets',
      priority: 'high',
      explanation: '"Later" leaves delivery of critical assets or features open-ended, which can block development or launch.',
      question: 'By what specific date will the items mentioned for "later" be provided?'
    },
    {
      pattern: /\bsoon\b/gi,
      label: 'Vague timeline: "soon"',
      category: 'Timeline & Deadline',
      priority: 'high',
      explanation: '"Soon" does not establish a concrete start date, milestone, or launch deadline.',
      question: 'When would you like to start, and what is your target launch date?'
    },
    {
      pattern: /\bprofessional\b/gi,
      label: 'Vague quality term: "professional"',
      category: 'Design Expectations',
      priority: 'medium',
      explanation: '"Professional" is subjective and depends on industry norms and brand positioning.',
      question: 'What brands or competitor sites represent the "professional" standard you are aiming for?'
    },
    {
      pattern: /\basap\b/gi,
      label: 'Vague urgency: "ASAP"',
      category: 'Timeline & Deadline',
      priority: 'high',
      explanation: '"ASAP" indicates urgency but provides no exact target date or priority order.',
      question: 'What is the earliest date you need the first version live?'
    },
    {
      pattern: /\b(?:cheap|budget[- ]friendly|low[- ]cost|inexpensive)\b/gi,
      label: 'Vague budget constraint',
      category: 'Budget',
      priority: 'high',
      explanation: 'Cost-sensitive language without a number makes it impossible to scope features accurately.',
      question: 'What is your maximum budget or target price range for this project?'
    },
    {
      pattern: /\b(?:nice|sleek|stylish|cool|fresh|premium|minimalist|minimal)\b/gi,
      label: 'Subjective aesthetic term',
      category: 'Design Expectations',
      priority: 'low',
      explanation: 'Subjective visual adjectives need concrete examples or brand guidelines to avoid rework.',
      question: 'Do you have brand colours, fonts, or example sites that match the style you have in mind?'
    },
    {
      pattern: /\b(?:fast|quick|speedy|urgent|right away|immediately)\b/gi,
      label: 'Unspecified urgent timeline',
      category: 'Timeline & Deadline',
      priority: 'high',
      explanation: 'Urgency is expressed without a calendar date, which risks misaligned expectations.',
      question: 'Is there a specific event or business deadline driving this timeline?'
    },
    {
      pattern: /\b(?:etc\.?|and more|and stuff|things like that|similar features)\b/gi,
      label: 'Open-ended scope phrase',
      category: 'Scope & Deliverables',
      priority: 'high',
      explanation: 'Open-ended phrasing leaves deliverables undefined and can lead to scope creep.',
      question: 'Could you list all the specific features or pages you expect included in the initial launch?'
    },
    {
      pattern: /\b(?:flexible|scalable|dynamic|basic|standard)\b/gi,
      label: 'Ambiguous technical/scope term',
      category: 'Technical Requirements',
      priority: 'medium',
      explanation: 'Terms like "basic", "standard", or "scalable" mean different things depending on technical complexity.',
      question: 'What specific capabilities or growth expectations should the technical solution support?'
    },
    {
      pattern: /\b(?:maybe|probably|possibly|might want|not sure)\b/gi,
      label: 'Uncertain requirement',
      category: 'Scope & Deliverables',
      priority: 'medium',
      explanation: 'Tentative language indicates a requirement has not been decided yet.',
      question: 'Should we treat this tentative item as part of the initial scope or as an optional phase-two item?'
    }
  ];

  const PROJECT_TYPE_RULES = [
    {
      pattern: /\b(?:e-?commerce\s+(?:website|site|store|platform)|online\s+store|web\s+store|shopify\s+store)\b/gi,
      label: 'E-commerce Website / Online Store',
      deliverable: 'E-commerce storefront setup and configuration',
      category: 'Project Type',
      explanation: 'Explicitly requests an online store / e-commerce website.'
    },
    {
      pattern: /\b(?:web\s*app(?:lication)?|saas\s+(?:platform|app|tool)|portal|dashboard)\b/gi,
      label: 'Web Application',
      deliverable: 'Web application interface and core workflows',
      category: 'Project Type',
      explanation: 'Explicitly requests an interactive web application or portal.'
    },
    {
      pattern: /\b(?:mobile\s+app(?:lication)?|ios\s+app|android\s+app)\b/gi,
      label: 'Mobile Application',
      deliverable: 'Mobile application build',
      category: 'Project Type',
      explanation: 'Explicitly requests a mobile application.'
    },
    {
      pattern: /\blanding\s+page\b/gi,
      label: 'Landing Page',
      deliverable: 'Single-page landing page design and build',
      category: 'Project Type',
      explanation: 'Explicitly requests a landing page.'
    },
    {
      pattern: /\b(?:website\s+redesign|redesign\s+(?:our|the|my)?\s*website|revamp\s+(?:our|the|my)?\s*site)\b/gi,
      label: 'Website Redesign',
      deliverable: 'Website redesign and migration',
      category: 'Project Type',
      explanation: 'Explicitly requests redesigning an existing website.'
    },
    {
      pattern: /\b(?:portfolio\s+(?:website|site)|booking\s+system)\b/gi,
      label: 'Specialized Website',
      deliverable: 'Custom website tailored to stated purpose',
      category: 'Project Type',
      explanation: 'Explicitly specifies the type of website required.'
    },
    {
      pattern: /\b(?:website|web\s*site|site)\b/gi,
      label: 'Website',
      deliverable: 'Website design and development',
      category: 'Project Type',
      explanation: 'Explicitly requests a website.'
    }
  ];

  const FEATURE_RULES = [
    {
      pattern: /\bcontact\s+form\b/gi,
      label: 'Contact form',
      deliverable: 'Contact form with submission handling',
      category: 'Required Features',
      explanation: 'Explicitly requests a contact form.'
    },
    {
      pattern: /\b(?:mobile\s+support|mobile[- ]friendly|responsive(?:\s+design)?|works\s+on\s+mobile)\b/gi,
      label: 'Mobile responsive support',
      deliverable: 'Responsive layout for mobile and desktop viewports',
      category: 'Required Features',
      explanation: 'Explicitly requires mobile device support / responsiveness.'
    },
    {
      pattern: /\b(?:user\s+auth(?:entication)?|member\s+logins?|logins?|sign\s*up|registration|user\s+accounts?)\b/gi,
      label: 'User authentication / member logins',
      deliverable: 'User registration and member login functionality',
      category: 'Required Features',
      explanation: 'Explicitly mentions user login, registration, or member accounts.'
    },
    {
      pattern: /\bupi(?:\s+payments?)?\b/gi,
      label: 'UPI payments',
      deliverable: 'UPI payment integration',
      category: 'Required Features',
      explanation: 'Explicitly requests UPI payment support.'
    },
    {
      pattern: /\bcard\s+payments?\b/gi,
      label: 'Card payments',
      deliverable: 'Card payment processing',
      category: 'Required Features',
      explanation: 'Explicitly requests card payment support.'
    },
    {
      pattern: /\b(?:payment(?:\s+gateway|\s+integration)?|checkout|stripe|paypal|credit\s+card)\b/gi,
      label: 'Payment / checkout integration',
      deliverable: 'Payment processing and checkout flow',
      category: 'Required Features',
      explanation: 'Explicitly mentions payment or checkout functionality.'
    },
    {
      pattern: /\bblog(?:\s+section)?\b/gi,
      label: 'Blog section',
      deliverable: 'Blog section setup',
      category: 'Required Features',
      explanation: 'Explicitly mentions a blog.'
    },
    {
      pattern: /\b(?:booking|appointment|reservation|scheduling|calendar)\b/gi,
      label: 'Booking / scheduling feature',
      deliverable: 'Booking or appointment scheduling workflow',
      category: 'Required Features',
      explanation: 'Explicitly requests booking, appointments, or scheduling.'
    },
    {
      pattern: /\b(?:search(?:\s+bar|\s+function)?|filter(?:ing|s)?)\b/gi,
      label: 'Search / filtering',
      deliverable: 'Search and filtering functionality',
      category: 'Required Features',
      explanation: 'Explicitly requests search or filtering capabilities.'
    },
    {
      pattern: /\b(?:cms|content\s+management|admin\s+panel|admin\s+dashboard)\b/gi,
      label: 'CMS / Admin management',
      deliverable: 'Content management or admin interface',
      category: 'Required Features',
      explanation: 'Explicitly requests an admin panel or content management capability.'
    },
    {
      pattern: /\b(?:seo|search\s+engine\s+optimization|analytics|google\s+analytics)\b/gi,
      label: 'SEO / Analytics',
      deliverable: 'Basic SEO setup and analytics integration',
      category: 'Required Features',
      explanation: 'Explicitly requests SEO or analytics tracking.'
    },
    {
      pattern: /\b(?:newsletter|email\s+subscription|mailing\s+list)\b/gi,
      label: 'Newsletter / email signup',
      deliverable: 'Newsletter signup integration',
      category: 'Required Features',
      explanation: 'Explicitly mentions newsletter or email list signup.'
    },
    {
      pattern: /\b(?:gallery|photo\s+gallery|image\s+slider|carousel)\b/gi,
      label: 'Image gallery / showcase',
      deliverable: 'Visual gallery or showcase section',
      category: 'Required Features',
      explanation: 'Explicitly requests a gallery or visual showcase.'
    },
    {
      pattern: /\b(?:menu|product\s+catalog|product\s+listings?|shopping\s+cart)\b/gi,
      label: 'Catalog / Menu / Cart',
      deliverable: 'Product catalog, menu, or cart display',
      category: 'Required Features',
      explanation: 'Explicitly mentions displaying a menu, catalog, or cart.'
    },
    {
      pattern: /\b(?:map|google\s+maps|location|directions)\b/gi,
      label: 'Map / location integration',
      deliverable: 'Embedded location map and directions',
      category: 'Required Features',
      explanation: 'Explicitly mentions a map or location display.'
    },
    {
      pattern: /\b(?:social\s+media(?:\s+links|\s+integration)?|instagram|facebook)\b/gi,
      label: 'Social media integration',
      deliverable: 'Social media links or feed integration',
      category: 'Required Features',
      explanation: 'Explicitly mentions social media integration.'
    },
    {
      pattern: /\b(?:multi[- ]?language|bilingual|translations?)\b/gi,
      label: 'Multi-language support',
      deliverable: 'Multi-language content support',
      category: 'Required Features',
      explanation: 'Explicitly requests support for multiple languages.'
    }
  ];

  const SPECIFIC_DETAIL_RULES = [
    {
      pattern: /\b(?:\d+\s*[–\-]\s*\d+|up\s+to\s+\d+|maximum\s+\d+)\s+(?:pages?|screens?|views?)(?:\s+max(?:imum)?)?\b/gi,
      dimension: 'pages',
      category: 'Scope & Deliverables',
      labelPrefix: 'Confirmed page/screen limit',
      explanation: 'Explicitly states a maximum page or screen limit.'
    },
    {
      pattern: /\b(\d+)\s+(?:pages?|screens?|views?)\b/gi,
      dimension: 'pages',
      category: 'Scope & Deliverables',
      labelPrefix: 'Confirmed page/screen count',
      explanation: 'Explicitly states the number of pages or screens.'
    },
    {
      pattern: /\b(?:(?:Home|Projects|About(?:\s+Us)?|Services|Contact|Pricing|FAQ)(?:\s*,\s*(?:and\s+)?(?:Home|Projects|About(?:\s+Us)?|Services|Contact|Pricing|FAQ))+|home\s*page|about\s*(?:us)?\s*page|services?\s*page|contact\s*page|pricing\s*page|faq\s*page)\b/gi,
      dimension: 'named_pages',
      category: 'Scope & Deliverables',
      labelPrefix: 'Confirmed named pages',
      explanation: 'Explicitly names specific pages to include.'
    },
    {
      pattern: /(?:[$£€₹]\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*[kK])?|\bRs\.?\s*\d[\d,]*(?:\.\d{1,2})?(?:\s*[kK])?|\b\d[\d,]*(?:\.\d{1,2})?\s*(?:USD|EUR|GBP|INR|CAD|AUD)\b|\bbudget\s+(?:is|of)\s+[$£€₹]?\d[\d,]*(?:\s*[kK])?)/gi,
      dimension: 'budget',
      category: 'Budget',
      labelPrefix: 'Confirmed budget',
      explanation: 'Explicitly states a monetary budget figure.'
    },
    {
      pattern: /\b(?:split\s+\d+\/\d+(?:\s+between\s+[^\.,;\n]{3,40})?|\d+\/\d+\s+(?:milestone|payment)\s+split)\b/gi,
      dimension: 'milestones',
      category: 'Budget',
      labelPrefix: 'Confirmed payment milestones',
      explanation: 'Explicitly defines payment milestone split.'
    },
    {
      pattern: /\b(?:(?:target\s+launch(?:\s+is)?|launch(?:\s+date)?(?:\s+is)?)\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?|by\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?|by\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|within\s+\d+\s+(?:days?|weeks?|months?)|in\s+\d+\s+(?:days?|weeks?|months?)|(?:timeline|delivery|launch|completion|turnaround)\s*(?:is|will\s+be|:)?\s*(?:around\s+)?\d+\s+(?:days?|weeks?|months?)|deadline\s*(?:is|:)?\s*[^\.,;\n]{3,30})/gi,
      dimension: 'timeline',
      category: 'Timeline & Deadline',
      labelPrefix: 'Confirmed timeline/deadline',
      explanation: 'Explicitly states a concrete timeframe or calendar deadline.'
    },
    {
      pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      dimension: 'contact_email',
      category: 'Technical Requirements',
      labelPrefix: 'Confirmed contact email',
      explanation: 'Explicitly specifies the contact routing email address.'
    },
    {
      pattern: /\b(?:wordpress|shopify|webflow|wix|squarespace|react|next\.?js|vue|angular|html\/css|node\.?js|python|django|laravel|flutter|react\s+native)\b/gi,
      dimension: 'technology',
      category: 'Technical Requirements',
      labelPrefix: 'Confirmed technology/platform',
      explanation: 'Explicitly specifies a preferred technology or platform.'
    },
    {
      pattern: /\b(?:for\s+(?:our|a|an|the)\s+[a-z][a-z\s-]{2,30}?(?=\s+(?:with|and|to|that|in|on|by|for|,|\.|$))|target\s+audience\s*(?:is|:)\s*[^\.,;\n]{3,45}|aimed\s+at\s+[^\.,;\n]{3,40}|for\s+(?:small\s+businesses|students|customers|patients|b2b|consumers|local\s+shoppers))/gi,
      dimension: 'audience',
      category: 'Target Audience',
      labelPrefix: 'Target context / audience',
      explanation: 'Explicitly identifies the business context or target audience.'
    },
    {
      pattern: /\b(?:we\s+(?:will|can)\s+(?:provide|send|supply)\s+(?:the\s+)?(?:copy|text|content|images|photos|logo|branding)|(?:copy|content|photos|images|logo)\s+(?:are|is)\s+ready|up\s+to\s+\d+\s+revisions?|\d+\s+rounds?\s+of\s+revisions?)\b/gi,
      dimension: 'assets_or_revisions',
      category: 'Client Responsibilities',
      labelPrefix: 'Confirmed client responsibility / revision limit',
      explanation: 'Explicitly states asset responsibility or revision terms.'
    }
  ];

  // Special deferred-asset pattern (e.g., "send the logo later", "provide photos next week")
  const DEFERRED_ASSET_RULE = {
    pattern: /\b(?:(?:will|'ll)\s+(?:send|provide|share)\s+(?:the\s+)?(?:logo|images|photos|content|copy|text)\s+later)\b/gi,
    label: 'Deferred client asset: logo/photos later',
    category: 'Client Responsibilities',
    priority: 'high',
    explanation: 'Client states they will send branding/photos later without a delivery date, creating a dependency risk.',
    question: 'When will you be able to send the logo, photos, or other brand assets so we can plan the design schedule?'
  };

  // Missing dimension definitions (all 10 required dimensions)
  const MISSING_DIMENSIONS = [
    {
      key: 'pages',
      label: 'Number of pages / screens',
      category: 'Scope & Deliverables',
      priority: 'high',
      explanation: 'The request does not specify how many pages or screens are needed, which directly drives design and development effort.',
      question: 'How many pages or screens do you require for the project (for example: Home, About, Services, Contact)?'
    },
    {
      key: 'features',
      label: 'Detailed required features',
      category: 'Required Features',
      priority: 'high',
      explanation: 'No specific functional features are confirmed, leaving core technical scope undefined.',
      question: 'Which specific features or user interactions are essential for the first release?'
    },
    {
      key: 'audience',
      label: 'Target audience',
      category: 'Target Audience',
      priority: 'medium',
      explanation: 'Understanding who will use the product is essential for layout, tone, accessibility, and user flow decisions.',
      question: 'Who is your primary target audience, and what key action do you want them to take?'
    },
    {
      key: 'budget',
      label: 'Budget',
      category: 'Budget',
      priority: 'high',
      explanation: 'No budget or price range is mentioned, making it difficult to propose an appropriate technical approach.',
      question: 'What is your target budget range for this project?'
    },
    {
      key: 'timeline',
      label: 'Timeline and deadline',
      category: 'Timeline & Deadline',
      priority: 'high',
      explanation: 'No concrete launch date or milestone schedule is stated.',
      question: 'What is your target launch date or preferred project timeline?'
    },
    {
      key: 'assets',
      label: 'Content and asset responsibilities',
      category: 'Client Responsibilities',
      priority: 'medium',
      explanation: 'It is unclear who will provide written copy, photography, branding assets, and domain/hosting access.',
      question: 'Will you provide all text copy, images, and branding assets, or do you need help creating them?'
    },
    {
      key: 'technology',
      label: 'Technology / platform preference',
      category: 'Technical Requirements',
      priority: 'medium',
      explanation: 'No preferred CMS, framework, or hosting platform is specified.',
      question: 'Do you have a preferred platform, CMS, or hosting setup (e.g., WordPress, Shopify, custom site), or should we recommend one?'
    },
    {
      key: 'revisions',
      label: 'Revision limits',
      category: 'Approval & Completion',
      priority: 'low',
      explanation: 'No limit on design or build revision rounds is defined, which can cause open-ended scope creep.',
      question: 'How many rounds of revisions should we include in the project scope?'
    },
    {
      key: 'approval',
      label: 'Approval authority',
      category: 'Approval & Completion',
      priority: 'low',
      explanation: 'It is not stated who has final sign-off authority on designs and deliverables.',
      question: 'Who will be the primary point of contact with final approval authority for each milestone?'
    },
    {
      key: 'completion',
      label: 'Definition of completion',
      category: 'Approval & Completion',
      priority: 'low',
      explanation: 'Acceptance and launch criteria (testing, browser support, handover, training) are not defined.',
      question: 'What criteria must be met for you to consider the project complete and ready for launch?'
    }
  ];

  function makeId(prefix, index) {
    return prefix + '_' + index + '_' + Math.random().toString(36).slice(2, 6);
  }

  function findMatches(text, regex) {
    const results = [];
    const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
    let match;
    while ((match = re.exec(text)) !== null) {
      if (match[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      results.push({
        quote: match[0],
        start: match.index,
        end: match.index + match[0].length
      });
    }
    return results;
  }

  /**
   * Resolves overlapping character spans so highlights never corrupt the text.
   * Priority: earlier start, then longer match, then 'unclear' vs 'confirmed' handled cleanly.
   */
  function resolveOverlaps(candidates) {
    const sorted = candidates.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      const lenDiff = (b.end - b.start) - (a.end - a.start);
      if (lenDiff !== 0) return lenDiff;
      return a.type === 'unclear' ? -1 : 1;
    });

    const accepted = [];
    let lastEnd = -1;

    for (let i = 0; i < sorted.length; i++) {
      const item = sorted[i];
      if (item.start >= lastEnd) {
        accepted.push(item);
        lastEnd = item.end;
      }
    }
    return accepted;
  }

  function analyze(rawText) {
    const text = (rawText || '').trim();
    if (!text) {
      return {
        findings: [],
        brief: buildEmptyBrief(),
        checklist: [],
        questions: [],
        conflicts: []
      };
    }

    const candidates = [];
    let counter = 1;

    // 1. Deferred asset phrases first (more specific than bare "later")
    findMatches(text, DEFERRED_ASSET_RULE.pattern).forEach(function (m) {
      candidates.push({
        id: makeId('f', counter++),
        type: 'unclear',
        category: DEFERRED_ASSET_RULE.category,
        label: DEFERRED_ASSET_RULE.label,
        quote: m.quote,
        start: m.start,
        end: m.end,
        explanation: DEFERRED_ASSET_RULE.explanation,
        questionPrompt: DEFERRED_ASSET_RULE.question,
        priority: DEFERRED_ASSET_RULE.priority,
        dimension: 'deferred_asset'
      });
    });

    // 2. Project types (confirmed)
    PROJECT_TYPE_RULES.forEach(function (rule) {
      findMatches(text, rule.pattern).forEach(function (m) {
        candidates.push({
          id: makeId('f', counter++),
          type: 'confirmed',
          category: rule.category,
          label: rule.label,
          deliverable: rule.deliverable,
          quote: m.quote,
          start: m.start,
          end: m.end,
          explanation: rule.explanation,
          dimension: 'project_type'
        });
      });
    });

    // 3. Features (confirmed)
    FEATURE_RULES.forEach(function (rule) {
      findMatches(text, rule.pattern).forEach(function (m) {
        candidates.push({
          id: makeId('f', counter++),
          type: 'confirmed',
          category: rule.category,
          label: rule.label,
          deliverable: rule.deliverable,
          quote: m.quote,
          start: m.start,
          end: m.end,
          explanation: rule.explanation,
          dimension: 'feature'
        });
      });
    });

    // 4. Specific details (pages, budget, timeline, tech, audience, revisions)
    SPECIFIC_DETAIL_RULES.forEach(function (rule) {
      findMatches(text, rule.pattern).forEach(function (m) {
        candidates.push({
          id: makeId('f', counter++),
          type: 'confirmed',
          category: rule.category,
          label: rule.labelPrefix + ': ' + m.quote.trim(),
          quote: m.quote,
          start: m.start,
          end: m.end,
          explanation: rule.explanation,
          dimension: rule.dimension
        });
      });
    });

    // 5. Vague / unclear expressions
    VAGUE_RULES.forEach(function (rule) {
      findMatches(text, rule.pattern).forEach(function (m) {
        candidates.push({
          id: makeId('f', counter++),
          type: 'unclear',
          category: rule.category,
          label: rule.label,
          quote: m.quote,
          start: m.start,
          end: m.end,
          explanation: rule.explanation,
          questionPrompt: rule.question,
          priority: rule.priority,
          dimension: 'vague'
        });
      });
    });

    // Resolve overlapping spans on the original text
    const resolvedSpans = resolveOverlaps(candidates);

    // Check for conflicting or ambiguous combinations
    const hasSimple = /\bsimple\b/i.test(text);
    const hasComplexScope = /\b(?:e-?commerce|payment|checkout|user\s+auth|login|dashboard|multi[- ]?language|booking)\b/i.test(text);
    const hasQuick = /\b(?:quickly|asap|fast|urgent|soon)\b/i.test(text);
    const hasBudgetConflict = /\b(?:affordable|cheap|low[- ]cost)\b/i.test(text) && hasComplexScope;

    if (hasSimple && hasComplexScope) {
      resolvedSpans.forEach(function (f) {
        if (f.type === 'unclear' && /\bsimple\b/i.test(f.quote)) {
          f.explanation += ' Note: "simple" may conflict with the more complex functional requirements also mentioned.';
          f.priority = 'high';
        }
      });
    }

    if (hasQuick && hasComplexScope) {
      resolvedSpans.forEach(function (f) {
        if (f.type === 'unclear' && /\b(?:quickly|asap|fast|urgent|soon)\b/i.test(f.quote)) {
          f.explanation += ' Note: An urgent timeline may conflict with the requested feature complexity.';
          f.priority = 'high';
        }
      });
    }

    if (hasBudgetConflict) {
      resolvedSpans.forEach(function (f) {
        if (f.type === 'unclear' && /\b(?:affordable|cheap|low[- ]cost)\b/i.test(f.quote)) {
          f.explanation += ' Note: Low-cost expectations may conflict with custom or e-commerce features.';
        }
      });
    }

    // Determine which missing dimensions are still absent
    const confirmedDimensions = new Set(
      resolvedSpans
        .filter(function (f) { return f.type === 'confirmed'; })
        .map(function (f) { return f.dimension; })
    );

    const hasPages = confirmedDimensions.has('pages') || confirmedDimensions.has('named_pages');
    const hasFeatures = confirmedDimensions.has('feature');
    const hasAudience = confirmedDimensions.has('audience');
    const hasBudget = confirmedDimensions.has('budget');
    const hasTimeline = confirmedDimensions.has('timeline');
    const hasTech = confirmedDimensions.has('technology');
    const hasAssets = /\b(?:we\s+(?:will|can)\s+(?:provide|send|supply)|(?:copy|content|photos|images|logo)\s+(?:are|is)\s+ready)\b/i.test(text);
    const hasRevisions = /\b(?:revisions?|rounds?\s+of\s+changes?)\b/i.test(text);
    const hasApproval = /\b(?:approv(?:al|e)|sign[- ]?off|decision\s+maker)\b/i.test(text);
    const hasCompletion = /\b(?:definition\s+of\s+(?:done|complete|completion)|launch\s+criteria|acceptance\s+criteria|handover)\b/i.test(text);

    const presenceMap = {
      pages: hasPages,
      features: hasFeatures,
      audience: hasAudience,
      budget: hasBudget,
      timeline: hasTimeline,
      assets: hasAssets,
      technology: hasTech,
      revisions: hasRevisions,
      approval: hasApproval,
      completion: hasCompletion
    };

    const missingFindings = [];
    MISSING_DIMENSIONS.forEach(function (dim) {
      if (!presenceMap[dim.key]) {
        missingFindings.push({
          id: makeId('m', counter++),
          type: 'missing',
          category: dim.category,
          label: dim.label,
          quote: 'To be confirmed',
          start: -1,
          end: -1,
          explanation: dim.explanation,
          questionPrompt: dim.question,
          priority: dim.priority,
          dimension: dim.key
        });
      }
    });

    const allFindings = resolvedSpans.concat(missingFindings);

    return {
      findings: allFindings,
      brief: generateBrief(allFindings, text),
      checklist: generateChecklist(allFindings),
      questions: generateQuestions(allFindings)
    };
  }

  function buildEmptyBrief() {
    return {
      overview: 'To be confirmed',
      projectType: 'To be confirmed',
      scopeAndDeliverables: 'To be confirmed',
      requiredFeatures: 'To be confirmed',
      targetAudience: 'To be confirmed',
      designExpectations: 'To be confirmed',
      timeline: 'To be confirmed',
      budget: 'To be confirmed',
      clientResponsibilities: 'To be confirmed',
      technicalRequirements: 'To be confirmed',
      approvalAndCompletion: 'To be confirmed'
    };
  }

  function uniqueList(arr) {
    const seen = new Set();
    return arr.filter(function (item) {
      const k = item.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  /**
   * Builds the 11-field structured project brief strictly from supported findings.
   * Any unsupported field is explicitly set to "To be confirmed".
   */
  function generateBrief(findings, rawText) {
    const confirmed = findings.filter(function (f) { return f.type === 'confirmed' || f.type === 'phased'; });
    const unclear = findings.filter(function (f) { return f.type === 'unclear'; });

    const projectTypes = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Project Type'; }).map(function (f) { return f.label; })
    );
    const features = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Required Features'; }).map(function (f) {
        return f.type === 'phased' ? f.label + ' (first-launch priority)' : f.label;
      })
    );
    const scopeItems = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Scope & Deliverables'; }).map(function (f) { return f.quote; })
    );
    const audiences = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Target Audience'; }).map(function (f) { return f.quote; })
    );
    const timelines = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Timeline & Deadline'; }).map(function (f) { return f.quote; })
    );
    const budgets = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Budget'; }).map(function (f) { return f.quote; })
    );
    const techItems = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Technical Requirements'; }).map(function (f) { return f.quote; })
    );
    const clientResp = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Client Responsibilities'; }).map(function (f) { return f.quote; })
    );
    const confirmedDesign = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Design Expectations' || f.category === 'Scope & Design'; })
        .map(function (f) { return f.quote; })
    );
    const approvalItems = uniqueList(
      confirmed.filter(function (f) { return f.category === 'Approval & Completion'; }).map(function (f) { return f.quote; })
    );

    const unclearDeferred = unclear
      .filter(function (f) { return f.category === 'Client Responsibilities'; })
      .map(function (f) { return '"' + f.quote + '" (delivery date to be confirmed)'; });

    const unclearDesign = uniqueList(
      unclear.filter(function (f) { return f.category === 'Design Expectations' || f.category === 'Scope & Design'; })
        .map(function (f) { return '"' + f.quote + '" (to be clarified)'; })
    );

    const overviewParts = [];
    if (projectTypes.length) overviewParts.push('Requested: ' + projectTypes.join(', '));
    if (audiences.length) overviewParts.push('Context: ' + audiences.join(', '));
    if (features.length) overviewParts.push('Key features: ' + features.join(', '));

    return {
      overview: overviewParts.length ? overviewParts.join(' | ') : 'To be confirmed',
      projectType: projectTypes.length ? projectTypes.join(', ') : 'To be confirmed',
      scopeAndDeliverables: scopeItems.length
        ? scopeItems.join(', ')
        : (projectTypes.length ? projectTypes.join(', ') + ' (exact page/screen count to be confirmed)' : 'To be confirmed'),
      requiredFeatures: features.length ? features.join(', ') : 'To be confirmed',
      targetAudience: audiences.length ? audiences.join(', ') : 'To be confirmed',
      designExpectations: confirmedDesign.length
        ? confirmedDesign.join('; ')
        : (unclearDesign.length ? unclearDesign.join('; ') : 'To be confirmed'),
      timeline: timelines.length ? timelines.join(', ') : 'To be confirmed',
      budget: budgets.length ? budgets.join(', ') : 'To be confirmed',
      clientResponsibilities: clientResp.length
        ? clientResp.join(', ')
        : (unclearDeferred.length ? unclearDeferred.join('; ') : 'To be confirmed'),
      technicalRequirements: techItems.length ? techItems.join(', ') : 'To be confirmed',
      approvalAndCompletion: approvalItems.length ? approvalItems.join('; ') : 'To be confirmed'
    };
  }

  function generateChecklist(findings) {
    const items = [];
    const seen = new Set();
    let idx = 1;

    findings.forEach(function (f) {
      if (f.type !== 'confirmed' && f.type !== 'phased') return;
      const text = f.deliverable || f.label;
      const key = text.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({
        id: 'chk_' + (idx++) + '_' + Math.random().toString(36).slice(2, 5),
        text: text,
        checked: false,
        sourceFindingId: f.id
      });
    });

    if (items.length === 0) {
      items.push({
        id: 'chk_default_1',
        text: 'Confirm core project deliverables with client before scoping',
        checked: false,
        sourceFindingId: null
      });
    }

    return items;
  }

  function generateQuestions(findings) {
    const questions = [];
    const seen = new Set();
    const confirmedDims = new Set();
    findings.forEach(function (f) {
      if (f.type === 'confirmed') {
        if (f.dimension) confirmedDims.add(f.dimension);
        if (f.resolvedFromDimension) confirmedDims.add(f.resolvedFromDimension);
      }
    });
    let idx = 1;

    findings.forEach(function (f) {
      if (f.type !== 'unclear' && f.type !== 'missing') return;
      if (f.type === 'missing' && f.dimension && confirmedDims.has(f.dimension)) return;
      const qText = f.questionPrompt || ('Could you clarify what you mean by "' + f.quote + '"?');
      const key = qText.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      questions.push({
        id: 'q_' + (idx++) + '_' + Math.random().toString(36).slice(2, 5),
        text: qText,
        priority: f.priority || (f.type === 'missing' ? 'medium' : 'medium'),
        category: f.category,
        sourceFindingId: f.id,
        sourceType: f.type
      });
    });

    const rank = { high: 0, medium: 1, low: 2 };
    questions.sort(function (a, b) {
      return (rank[a.priority] || 1) - (rank[b.priority] || 1);
    });

    return questions;
  }

  function normalizeText(str) {
    return (str || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function getFindingStableKey(f) {
    if (f.type === 'missing' && f.dimension) {
      return 'dim::' + f.dimension;
    }
    if (f.resolvedFromDimension) {
      return 'dim::' + f.resolvedFromDimension;
    }
    return normalizeText(f.category) + '::' + normalizeText(f.label);
  }

  /**
   * Analyses a client follow-up reply against the original request and current findings.
   * Never replaces the original message and never marks a requirement resolved
   * without explicit supporting evidence in the reply.
   */
  function analyzeFollowUp(originalMessage, currentFindings, replyText, previousReplies) {
    const cleanReply = (replyText || '').trim();
    if (!cleanReply) {
      return { status: 'empty', updatedFindings: currentFindings, diff: null };
    }

    const normReply = normalizeText(cleanReply);
    if (normReply === normalizeText(originalMessage)) {
      return { status: 'duplicate', updatedFindings: currentFindings, diff: null };
    }
    if (Array.isArray(previousReplies) && previousReplies.some(function (r) { return normalizeText(r.text) === normReply; })) {
      return { status: 'duplicate', updatedFindings: currentFindings, diff: null };
    }

    const replyAnalysis = analyze(cleanReply);
    const replyConfirmed = replyAnalysis.findings.filter(function (f) { return f.type === 'confirmed'; });
    const replyUnclear = replyAnalysis.findings.filter(function (f) { return f.type === 'unclear'; });

    // Extract explicit quotes for approval/completion/revisions/assets if present in reply
    const extraEvidence = [];
    const extraRules = [
      {
        dimension: 'revisions',
        category: 'Approval & Completion',
        label: 'Confirmed revision limit',
        pattern: /\b(?:up\s+to\s+\d+\s+(?:design\s+)?revision\s+rounds?|\d+\s+(?:included\s+)?(?:design\s+)?revision\s+rounds?|up\s+to\s+\d+\s+revisions?|\d+\s+rounds?\s+of\s+(?:revisions?|changes?)|unlimited\s+revisions?)\b/i
      },
      {
        dimension: 'approval',
        category: 'Approval & Completion',
        label: 'Confirmed approval authority',
        pattern: /\b(?:[A-Z][a-z]+(?:\s+from\s+[a-z]+)?\s+has\s+final\s+sign[- ]?off|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+will\s+(?:approve|sign\s*off)|before\s+final\s+sign[- ]?off|approval\s+(?:from|by)\s+[^\.,;\n]{2,35}|i\s+will\s+(?:approve|sign\s*off)|decision\s+maker\s+is\s+[^\.,;\n]{2,35})\b/i
      },
      {
        dimension: 'completion',
        category: 'Approval & Completion',
        label: 'Confirmed completion criteria',
        pattern: /\b(?:complete\s+when\s+[^\.,;\n]{4,50}|launch\s+criteria\s*[:\-]?\s*[^\.,;\n]{4,50}|acceptance\s+criteria\s*[:\-]?\s*[^\.,;\n]{4,50}|ready\s+for\s+launch\s+after\s+[^\.,;\n]{4,45})\b/i
      },
      {
        dimension: 'assets',
        category: 'Client Responsibilities',
        label: 'Confirmed asset delivery',
        pattern: /\b(?:(?:we|i)(?:\s+will|'ll|\s+can)\s+(?:upload|send|provide|share|supply)\s+(?:the\s+)?(?:studio\s+)?(?:logo|copy|text|content|images|photos|branding)[^\.,;\n]{0,45}|(?:logo|copy|content|images|photos)\s+(?:will\s+be\s+ready|are|is\s+ready)[^\.,;\n]{0,30})\b/i
      },
      {
        dimension: 'design',
        category: 'Design Expectations',
        label: 'Confirmed design direction',
        pattern: /\b(?:(?:dark|light|minimal|minimalist|editorial|clean|modern)[\s,]+(?:minimal|clean|modern)?\s*(?:look|style|design|layout|theme|aesthetic)\s+(?:like|similar\s+to|inspired\s+by)\s+[^\.,;\n]{2,40}|(?:design|style|look|theme|aesthetic)\s+(?:like|similar\s+to|inspired\s+by)\s+[^\.,;\n]{2,45}|(?:use|with)\s+(?:brand\s+)?colou?rs?\s+[^\.,;\n]{3,45})\b/i
      },
      {
        dimension: 'audience',
        category: 'Target Audience',
        label: 'Confirmed target audience',
        pattern: /\b(?:target\s+(?:audience|customers|users)\s+(?:are|is|will\s+be)\s+[^\.,;\n]{3,50}|aimed\s+at\s+[^\.,;\n]{3,45}|for\s+(?:local\s+)?(?:customers|families|businesses|students|patients|clients|shoppers)[^\.,;\n]{0,30})\b/i
      }
    ];

    extraRules.forEach(function (rule) {
      const m = cleanReply.match(rule.pattern);
      if (m) {
        extraEvidence.push({
          id: makeId('fu', 1),
          type: 'confirmed',
          category: rule.category,
          label: rule.label + ': ' + m[0].trim(),
          quote: m[0].trim(),
          start: -1,
          end: -1,
          explanation: 'Explicitly clarified in client follow-up reply.',
          dimension: rule.dimension,
          source: 'follow-up'
        });
      }
    });

    const allReplyConfirmed = replyConfirmed.concat(extraEvidence);

    // Map which dimensions have confirmed evidence in the reply
    const replyDimEvidence = {};
    allReplyConfirmed.forEach(function (f) {
      if (f.dimension === 'pages' || f.dimension === 'named_pages') {
        replyDimEvidence.pages = replyDimEvidence.pages || f;
      } else if (f.dimension === 'feature') {
        replyDimEvidence.features = replyDimEvidence.features || f;
      } else if (f.dimension === 'assets_or_revisions') {
        if (/revision/i.test(f.quote)) replyDimEvidence.revisions = replyDimEvidence.revisions || f;
        else replyDimEvidence.assets = replyDimEvidence.assets || f;
      } else if (f.dimension) {
        replyDimEvidence[f.dimension] = replyDimEvidence[f.dimension] || f;
      }
    });

    const updatedFindings = currentFindings.map(function (item) {
      return Object.assign({}, item);
    });

    const missingToConfirmed = [];
    const unclearToConfirmed = [];
    const removedFromScope = [];
    const phaseChanged = [];
    const newlyClarifiedDetails = [];

    // 0. Detect explicit scope removals & priority/phase changes in reply
    const removalPatterns = [
      /(?:dropping|drop|skipping|skip|removing|remove|cutting|cut)\s+(?:the\s+)?(?:custom\s+)?([^\.,;\n—-]{3,40})/gi,
      /([^\.,;\n]{3,35})\s+(?:is|are)\s+(?:dropped|skipped|removed|out\s+of\s+scope|not\s+needed)\s+(?:for\s+(?:v1|now|phase\s*1))?/gi
    ];
    const removalPhrases = [];
    removalPatterns.forEach(function (re) {
      let m;
      while ((m = re.exec(cleanReply)) !== null) {
        removalPhrases.push({ full: m[0].trim(), target: normalizeText(m[1]) });
      }
    });

    const phasePatterns = [
      /launch\s+(?:the\s+)?([^\.,;\n]{3,45}?)\s+first\b/gi,
      /(?:prioritise|prioritize)\s+(?:the\s+)?([^\.,;\n]{3,45}?)\s+for\s+(?:v1|first\s+launch|phase\s*1)/gi
    ];
    const phasePhrases = [];
    phasePatterns.forEach(function (re) {
      let m;
      while ((m = re.exec(cleanReply)) !== null) {
        phasePhrases.push({ full: m[0].trim(), target: normalizeText(m[1]) });
      }
    });

    updatedFindings.forEach(function (f) {
      if (f.type !== 'confirmed' && f.type !== 'unclear') return;
      const fLabelNorm = normalizeText(f.label);
      const fQuoteNorm = normalizeText(f.quote);

      // Check removal
      const matchedRemoval = removalPhrases.find(function (rp) {
        return (
          (fQuoteNorm && rp.target.indexOf(fQuoteNorm) !== -1) ||
          (rp.target.indexOf('admin dashboard') !== -1 && fLabelNorm.indexOf('admin') !== -1) ||
          (rp.target.indexOf('blog') !== -1 && fLabelNorm.indexOf('blog') !== -1)
        );
      });
      if (matchedRemoval) {
        f.type = 'removed';
        f.quote = matchedRemoval.full;
        f.explanation = 'Removed from scope in client follow-up: "' + matchedRemoval.full + '".';
        f.source = 'follow-up';
        removedFromScope.push({
          label: f.label,
          quote: matchedRemoval.full,
          category: f.category
        });
        return;
      }

      // Check priority/phase change (e.g., "launch the booking + UPI payments first")
      const matchedPhase = phasePhrases.find(function (pp) {
        return (
          (fQuoteNorm && pp.target.indexOf(fQuoteNorm) !== -1) ||
          (pp.target.indexOf('booking') !== -1 && fLabelNorm.indexOf('booking') !== -1) ||
          (pp.target.indexOf('upi') !== -1 && fLabelNorm.indexOf('upi') !== -1)
        );
      });
      if (matchedPhase) {
        f.type = 'phased';
        f.phaseNote = 'Prioritised for first launch (v1)';
        f.explanation = 'Prioritised for first launch (v1) in follow-up: "' + matchedPhase.full + '".';
        f.source = 'follow-up';
        phaseChanged.push({
          label: f.label,
          quote: matchedPhase.full,
          category: f.category
        });
      }
    });

    // 1. Check Missing -> Confirmed
    for (let i = updatedFindings.length - 1; i >= 0; i--) {
      const f = updatedFindings[i];
      if (f.type === 'missing' && f.dimension && replyDimEvidence[f.dimension]) {
        const ev = replyDimEvidence[f.dimension];
        const beforeLabel = f.label;
        f.type = 'confirmed';
        f.resolvedFromDimension = f.dimension;
        f.label = ev.label;
        f.quote = ev.quote;
        f.explanation = 'Resolved in client follow-up: "' + ev.quote + '".';
        f.source = 'follow-up';
        if (ev.deliverable) f.deliverable = ev.deliverable;
        missingToConfirmed.push({
          key: getFindingStableKey(f),
          before: beforeLabel + ' (Missing)',
          after: ev.label + ' — "' + ev.quote + '"',
          category: f.category
        });
        newlyClarifiedDetails.push(ev.label + ' ("' + ev.quote + '")');
      }
    }

    // 2. Check Unclear -> Confirmed (only if reply has confirmed evidence in matching category/dimension)
    updatedFindings.forEach(function (f) {
      if (f.type !== 'unclear') return;
      let matchingEvidence = null;
      if (f.category === 'Budget' && replyDimEvidence.budget) {
        matchingEvidence = replyDimEvidence.budget;
      } else if (f.category === 'Timeline & Deadline' && replyDimEvidence.timeline) {
        matchingEvidence = replyDimEvidence.timeline;
      } else if (f.category === 'Timeline & Assets' && (replyDimEvidence.timeline || replyDimEvidence.assets)) {
        matchingEvidence = replyDimEvidence.assets || replyDimEvidence.timeline;
      } else if (f.category === 'Client Responsibilities' && replyDimEvidence.assets) {
        matchingEvidence = replyDimEvidence.assets;
      } else if (f.category === 'Technical Requirements' && replyDimEvidence.technology) {
        matchingEvidence = replyDimEvidence.technology;
      } else if ((f.category === 'Design Expectations' || f.category === 'Scope & Design') && replyDimEvidence.design) {
        matchingEvidence = replyDimEvidence.design;
      } else if (f.category === 'Scope & Deliverables' && (replyDimEvidence.pages || replyDimEvidence.features)) {
        matchingEvidence = replyDimEvidence.pages || replyDimEvidence.features;
      } else if (f.category === 'Scope & Design' && replyDimEvidence.pages) {
        matchingEvidence = replyDimEvidence.pages;
      }

      if (matchingEvidence) {
        const beforeQuote = f.quote;
        f.type = 'confirmed';
        f.label = matchingEvidence.label;
        f.quote = matchingEvidence.quote;
        f.explanation = 'Clarified in follow-up (previously "' + beforeQuote + '"): "' + matchingEvidence.quote + '".';
        f.source = 'follow-up';
        unclearToConfirmed.push({
          key: getFindingStableKey(f),
          before: '"' + beforeQuote + '" (Unclear)',
          after: matchingEvidence.label + ' — "' + matchingEvidence.quote + '"',
          category: f.category
        });
      }
    });

    // 3. Check newly introduced Confirmed or Unclear items not already in updatedFindings
    const existingKeys = new Set(updatedFindings.map(getFindingStableKey));
    const existingQuotes = new Set(
      updatedFindings
        .filter(function (f) { return f.quote && f.quote !== 'To be confirmed'; })
        .map(function (f) { return normalizeText(f.quote); })
    );

    const newlyIntroduced = [];
    allReplyConfirmed.concat(replyUnclear).forEach(function (rf) {
      const k = getFindingStableKey(rf);
      const qNorm = normalizeText(rf.quote);
      // Skip if this exact item or quote is already represented
      if (existingKeys.has(k) || (qNorm && existingQuotes.has(qNorm))) return;
      // Skip if this item was just marked removed or phased in this reply
      const isRemovedOrPhased = removedFromScope.concat(phaseChanged).some(function (x) {
        return (qNorm && normalizeText(x.quote).indexOf(qNorm) !== -1) ||
          normalizeText(x.label) === normalizeText(rf.label);
      });
      if (isRemovedOrPhased) return;
      // Also skip if it was already used to resolve a missing/unclear item above
      const alreadyUsed = missingToConfirmed.concat(unclearToConfirmed).some(function (m) {
        return m.after.indexOf('"' + rf.quote + '"') !== -1;
      });
      if (alreadyUsed && rf.type === 'confirmed') return;

      const added = Object.assign({}, rf, {
        id: makeId('fu', Math.floor(Math.random() * 1000)),
        start: -1,
        end: -1,
        source: 'follow-up',
        explanation: rf.explanation + ' (Introduced in client follow-up)'
      });
      updatedFindings.push(added);
      existingKeys.add(k);
      if (qNorm) existingQuotes.add(qNorm);
      newlyIntroduced.push({
        type: added.type,
        label: added.label,
        quote: added.quote,
        category: added.category
      });
      if (added.type === 'confirmed') {
        newlyClarifiedDetails.push(added.label + ' ("' + added.quote + '")');
      }
    });

    const hasAnyChange =
      missingToConfirmed.length > 0 ||
      unclearToConfirmed.length > 0 ||
      removedFromScope.length > 0 ||
      phaseChanged.length > 0 ||
      newlyIntroduced.length > 0;

    if (!hasAnyChange) {
      return {
        status: 'no_changes',
        updatedFindings: currentFindings,
        diff: {
          missingToConfirmed: [],
          unclearToConfirmed: [],
          removedFromScope: [],
          phaseChanged: [],
          newlyIntroduced: [],
          newlyClarifiedDetails: [],
          remainingUnresolved: currentFindings.filter(function (f) {
            return f.type === 'missing' || f.type === 'unclear';
          })
        }
      };
    }

    const remainingUnresolved = updatedFindings.filter(function (f) {
      return f.type === 'missing' || f.type === 'unclear';
    });

    return {
      status: 'ok',
      updatedFindings: updatedFindings,
      diff: {
        missingToConfirmed: missingToConfirmed,
        unclearToConfirmed: unclearToConfirmed,
        removedFromScope: removedFromScope,
        phaseChanged: phaseChanged,
        newlyIntroduced: newlyIntroduced,
        newlyClarifiedDetails: newlyClarifiedDetails,
        remainingUnresolved: remainingUnresolved
      }
    };
  }

  /**
   * Compares two saved snapshots (snapA -> snapB) using stable requirement keys.
   */
  function compareSnapshots(snapA, snapB, briefFieldDefs) {
    if (snapA && snapB && snapA.projectId && snapB.projectId && snapA.projectId !== snapB.projectId) {
      return {
        error: 'cross_project',
        newlyConfirmed: [],
        newlyIntroduced: [],
        unresolved: [],
        briefChanges: [],
        checklistChanges: { added: [], removed: [], statusChanged: [] }
      };
    }

    const mapA = {};
    (snapA.findings || []).forEach(function (f) {
      mapA[getFindingStableKey(f)] = f;
    });

    const mapB = {};
    (snapB.findings || []).forEach(function (f) {
      mapB[getFindingStableKey(f)] = f;
    });

    const newlyConfirmed = [];
    const newlyIntroduced = [];
    const unresolved = [];

    Object.keys(mapB).forEach(function (key) {
      const fb = mapB[key];
      const fa = mapA[key];

      if (fb.type === 'confirmed' && fa && (fa.type === 'missing' || fa.type === 'unclear')) {
        newlyConfirmed.push({
          label: fb.label,
          fromType: fa.type,
          quote: fb.quote,
          category: fb.category
        });
      } else if (!fa) {
        newlyIntroduced.push({
          label: fb.label,
          type: fb.type,
          quote: fb.quote,
          category: fb.category
        });
      }

      if (fb.type === 'missing' || fb.type === 'unclear') {
        unresolved.push({
          label: fb.label,
          type: fb.type,
          quote: fb.quote,
          category: fb.category
        });
      }
    });

    const briefChanges = [];
    (briefFieldDefs || []).forEach(function (def) {
      const valA = (snapA.brief && snapA.brief[def.key]) || 'To be confirmed';
      const valB = (snapB.brief && snapB.brief[def.key]) || 'To be confirmed';
      if (valA !== valB) {
        briefChanges.push({
          label: def.label,
          before: valA,
          after: valB
        });
      }
    });

    const chkMapA = {};
    (snapA.checklist || []).forEach(function (c) {
      chkMapA[normalizeText(c.text)] = c;
    });
    const chkMapB = {};
    (snapB.checklist || []).forEach(function (c) {
      chkMapB[normalizeText(c.text)] = c;
    });

    const checklistAdded = [];
    const checklistRemoved = [];
    const checklistStatusChanged = [];

    Object.keys(chkMapB).forEach(function (k) {
      if (!chkMapA[k]) {
        checklistAdded.push(chkMapB[k].text);
      } else if (chkMapA[k].checked !== chkMapB[k].checked) {
        checklistStatusChanged.push({
          text: chkMapB[k].text,
          checked: chkMapB[k].checked
        });
      }
    });
    Object.keys(chkMapA).forEach(function (k) {
      if (!chkMapB[k]) {
        checklistRemoved.push(chkMapA[k].text);
      }
    });

    return {
      newlyConfirmed: newlyConfirmed,
      newlyIntroduced: newlyIntroduced,
      unresolved: unresolved,
      briefChanges: briefChanges,
      checklistChanges: {
        added: checklistAdded,
        removed: checklistRemoved,
        statusChanged: checklistStatusChanged
      }
    };
  }

  global.GapFinderAnalyzer = {
    analyze: analyze,
    analyzeFollowUp: analyzeFollowUp,
    compareSnapshots: compareSnapshots,
    getFindingStableKey: getFindingStableKey,
    generateBrief: generateBrief,
    generateChecklist: generateChecklist,
    generateQuestions: generateQuestions,
    buildEmptyBrief: buildEmptyBrief
  };
})(window);
