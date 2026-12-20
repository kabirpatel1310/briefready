BRIEFREADY — CINEMATIC PRODUCT DESIGN SYSTEM + CORE EXPERIENCE
You are designing BriefReady, a premium, futuristic, visually extraordinary web application for CodeWarriors India 2026 Round 2.
This is not a generic AI SaaS dashboard. It must feel like a professionally art-directed product designed by an elite product design studio.
Product tagline: Clarify before you build.
Product purpose: A user pastes a vague client request. BriefReady analyses the wording, identifies confirmed requirements, uncertainty, missing decisions and exclusions, then produces an evidence-backed editable project brief and prioritized client questions.
The experience must feel immediately impressive when a hackathon judge opens it.
1. CREATIVE DIRECTION
Create a distinctive visual identity combining:


Cinematic futuristic interface design.

Premium editorial typography.

Experimental but disciplined composition.

Sophisticated glass surfaces and layered depth.

Rich gradients and dramatic colour grading.

Subtle 3D-inspired visual elements.

Beautifully designed data visualization.

Fluid, intentional micro-interactions.
The design should feel closer to an Awwwards-level digital product than a conventional admin dashboard.
Do NOT create a generic purple-gradient AI landing page.
2. COLOUR SYSTEM
Use a deep, cinematic midnight palette as the foundation.
Suggested design tokens:


Background: #070B18

Elevated surfaces: #101A2D

Secondary surfaces: #17243A

Primary text: #F5F7FF

Secondary text: #A5B3C8

Electric teal: #25E6C1

Ultraviolet: #895CFF

Electric blue: #478CFF

Acid lime: #D4FF68

Amber: #FFBE69

Coral/red: #FF647C

Muted blue-grey: #91A3BA
Create sophisticated gradient combinations involving electric blue, ultraviolet and teal.
Use dramatic radial lighting, atmospheric gradient transitions, subtle grain and selective neon illumination.
Do not make every element glow. Use lighting as an intentional visual accent.
IMPORTANT: Preserve distinct semantic colours:


Confirmed = teal.

Unclear = amber.

Missing = coral/red.

Excluded = muted blue-grey.
Every status must also have an explicit text label. Colour alone must never communicate meaning.
3. TYPOGRAPHY AND DESIGN LANGUAGE
Use an expressive geometric typeface such as Space Grotesk or Sora for headlines, paired with Inter or Geist for body text.
Headlines should be large, bold and memorable.
Use:


Strong typographic hierarchy.

Carefully controlled letter spacing.

Large whitespace around important content.

Crisp dividers and fine borders.

Refined corner radii.

Layered shadows.

Intentional asymmetry.
Avoid excessive rounded cards everywhere.
The application should feel sophisticated, not childish or arcade-like.
4. SCREEN A — CINEMATIC LANDING AND REQUEST INPUT
Create the first screen as a stunning full-width desktop web experience.
The first viewport must immediately communicate what BriefReady does.
HEADER:


BriefReady brand mark and wordmark.

Tagline: Clarify before you build.

Minimal navigation.

Privacy indicator.

A clear primary action to start.
HERO: Use the headline:
"Turn vague requests into build-ready briefs."
Make the typography visually striking. Highlight selected words with an elegant electric gradient or carefully designed accent treatment.
Supporting text:
"Stop guessing what your client means. Extract what is clear, expose what is missing, and build with confidence."
Create a distinctive abstract visual composition representing transformation from scattered information into an organized project blueprint.
Use layered document-like geometry, luminous lines, floating structured elements or other original visual storytelling.
Do not use generic robot illustrations.
REQUEST INPUT: Create a visually dominant request composer.
Include:


A large textarea with the placeholder: "Paste your client's project request here..."

Maximum character count of 5000.

Live character counter.

Primary CTA: "Generate Brief".

Three example selectors:


Vague website request.

Hedged requirement.

Explicit exclusion.
Example input: "Build a modern website quickly."
Below the composer, show this privacy notice:
"Do not paste confidential client data. Text is processed for this session and not stored."
Include a subtle explanation of the three stages:
01 — Understand the request. 02 — Verify the evidence. 03 — Build the brief.
Make this section beautiful, interactive-looking and memorable without overwhelming the primary input.
Provide a convincing empty state and a designed loading state for when analysis begins.
5. SCREEN B — THE ANALYSIS WORKSPACE
This is the most important screen.
It should feel like a sophisticated intelligence and project-clarification workstation.
Do not simply create a list of coloured cards.
Build an elegant workspace that makes the relationship between original client wording and extracted requirements immediately understandable.
TOP SECTION:


BriefReady brand/header.

Current project/request context.

Analysis status.

Request completeness indicator.

Clear navigation between the original request and resulting brief.
MAIN REVIEW AREA:
Create a desktop two-column layout.
LEFT COLUMN — ORIGINAL CLIENT REQUEST
Show the original input:
"Build a modern website quickly."
Highlight the exact words:


"website" — Confirmed.

"modern" — Unclear.

"quickly" — Unclear.
Use distinct, readable highlight treatments corresponding to the semantic status colours.
Add an evidence legend.
Clicking a highlighted phrase should visually focus its associated claim.
RIGHT COLUMN — EVIDENCE REVIEW
Organize findings into four distinct groups:
CONFIRMED


Website is requested.

Quote: "website"

Reason: Names the deliverable.
UNCLEAR


Style is described as modern.

Quote: "modern"

Reason: No concrete definition.

Timing is described as quickly.

Quote: "quickly"

Reason: No date given.
MISSING


Project goal.

Required pages.

Content requirements.

Budget.
Show missing values as "To be confirmed".
EXCLUDED Show a dedicated section, with an appropriate empty state when no explicit exclusions are present.
Every claim should display:


Status label.

Claim description.

Exact source quotation.

Reason for classification.
Cards and source highlights should have a visually connected interaction design.
Do not invent requirements or display unsupported facts.
6. EDITABLE PROJECT BRIEF
Below the evidence review, create a beautifully designed editable brief workspace.
Include:


Project brief title.

Confirmed scope.

Editable brief fields.

Missing fields with a visually distinct "To be confirmed" treatment.

Deliverables checklist.

Explicit exclusions.

Open decisions.
Use the sample project data consistently.
Only confirmed requirements should populate confirmed brief values. Unclear and missing requirements must not be presented as agreed scope.
The brief should resemble a beautifully formatted, professional project document rather than a generic web form.
7. CLIENT QUESTIONS
Create a prioritized questions section.
Show:


Priority indicators such as P1 and P2.

Question text.

Why the question matters.

Clear visual separation between critical and lower-priority questions.
For the sample request, include:
"What should visitors be able to do?"
Why: "The project goal determines the pages and required features."
Make the questions easy to scan.
8. INTERACTION AND MOTION DIRECTION
Design the interface with the expectation that it will eventually have premium motion implemented in React.
Specify visual behaviour for:


Cinematic page entrance.

Staggered hero text reveals.

Smooth navigation transitions.

Subtle gradient movement.

Elegant hover responses.

Button press feedback.

Animated loading indicators.

Sequential evidence-highlight pulses.

Smooth transitions between input and review.

Animated progress indicators.

Subtle depth and parallax where appropriate.
Motion should feel deliberate, smooth and expensive.
Avoid constant distracting motion.
Account for reduced-motion accessibility preferences.
9. RESPONSIVE DESIGN
Create desktop and mobile adaptations.
Desktop target: 1440px.
Mobile target: 375–390px.
On mobile:


Stack the review columns.

Preserve readable quotations.

Keep primary actions accessible.

Avoid horizontal scrolling.

Maintain the visual identity without cramming desktop layouts into a small screen.
10. ACCESSIBILITY AND USABILITY


Maintain at least 4.5:1 text contrast.

Use visible labels for inputs.

Provide visible keyboard focus states.

Never communicate a status using colour alone.

Keep text readable against gradient surfaces.

Make every interactive element visually recognizable.

Preserve functionality and readability over decorative effects.
11. STRICT PRODUCT CONSTRAINTS
Do not introduce:


Login or registration screens.

User accounts.

Subscription or pricing pages.

Database history.

Fake customer testimonials.

Fake usage statistics.

Fake AI accuracy scores.

Unsupported requirements.

Unrequested project-management features.

Generic chatbot interfaces.

Fake buttons that imply unavailable functionality.
This is a focused evidence-backed briefing tool.
The application must remain practical and demonstrably usable.
12. DELIVERABLE
Generate two connected, professionally art-directed screens:


The cinematic landing/request-input screen.

The full analysis/review/editable-brief workspace.
Ensure both screens share one cohesive visual identity and reusable component system.
Show meaningful interaction states and responsive variations.
Make the finished design feel genuinely exceptional: the kind of interface that makes someone stop scrolling and inspect the product.
The priority is a combination of visual impact, clarity, originality, precision and product credibility.
Do not compromise the product's actual workflow for visual spectacle.