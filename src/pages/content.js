import { h } from '../components/ui/dom.js';
import { Card } from '../components/ui/Card.js';
import { Badge } from '../components/ui/Badge.js';
import { SegmentedControl } from '../components/ui/SegmentedControl.js';
import { pageHead } from './pagekit.js';
import { SELLERS } from '../mock/sellers.js';
import { SellerCard } from '../components/domain/SellerCard.js';

export function renderHowItWorksPage() {
  const page = h('div', { class: 'page how-page' });

  const heroSvg = '<svg viewBox="0 0 240 120" width="240" height="120" aria-hidden="true"><rect x="10" y="20" width="60" height="40" rx="8" fill="#EEF1FF" stroke="#3B5BFF"/><text x="40" y="45" text-anchor="middle" font-size="12" fill="#3B5BFF">Buyer</text><path d="M75 40 L105 40" stroke="#3B5BFF" stroke-width="2" marker-end="url(#a)"/><circle cx="130" cy="40" r="22" fill="#F2FAF5" stroke="#1A7F4B"/><text x="130" y="44" text-anchor="middle" font-size="11" fill="#1A7F4B">Seller</text><path d="M155 40 L185 40" stroke="#1A7F4B" stroke-width="2"/><rect x="190" y="20" width="40" height="40" rx="8" fill="#FFF8E8" stroke="#8A5A00"/><text x="210" y="45" text-anchor="middle" font-size="10" fill="#8A5A00">Record</text><defs><marker id="a" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#3B5BFF"/></marker></defs></svg>';

  const buyerSteps = [
    ['1. Look up the seller', 'Search by handle before you pay. See confirmed deliveries, open disputes, tier and recent community posts.'],
    ['2. Pay safely', 'Pay only through the identifiers registered by the seller. Keep your transaction ID.'],
    ['3. Confirm delivery', 'Use the single-use link the seller sends. Your answer builds the seller record.'],
    ['4. Review and report', 'If something goes wrong, file a report with proof. The seller has 72 hours to reply.'],
  ];
  const sellerSteps = [
    ['1. Create your profile', 'Add your handle, category and city. Verify your identity and payment details.'],
    ['2. Add orders', 'Create a confirmation link for each order. Send it to the buyer.'],
    ['3. Wait for confirmation', 'A confirmed delivery counts on your public record.'],
    ['4. Reply to reports', 'You get 72 hours to reply before staff review.'],
  ];

  const tabState = { value: 'buyer' };
  const stepsHost = h('div', { class: 'how-steps' });
  function renderSteps() {
    const list = tabState.value === 'buyer' ? buyerSteps : sellerSteps;
    stepsHost.replaceChildren(
      ...list.map(([title, text], i) =>
        h('div', { class: 'how-step' },
          h('div', { class: 'how-step__num' }, String(i + 1)),
          h('div', { class: 'how-step__body' }, h('h3', { class: 'how-step__title' }, title), h('p', { class: 'how-step__text' }, text))
        )
      )
    );
  }
  renderSteps();

  const tabs = SegmentedControl({
    name: 'how-tab',
    ariaLabel: 'Journey',
    options: [{ value: 'buyer', label: 'Buyer' }, { value: 'seller', label: 'Seller' }],
    value: 'buyer',
    onChange: (v) => { tabState.value = v; renderSteps(); },
  });

  const tierLadder = h('div', { class: 'tier-ladder' },
    ...['Unverified','Verified','Bronze','Silver','Gold'].map((t, i) =>
      h('div', { class: 'tier-ladder__rung' },
        h('span', { class: 'tier-ladder__dot' }),
        h('span', { class: 'tier-ladder__label' }, t)
      )
    )
  );

  const exampleSeller = SELLERS.length ? { ...SELLERS[0], sample: true } : null;
  const exampleHost = h('div', { class: 'how-example' },
    h('p', { class: 'ops-muted' }, 'Clearly labelled sample seller:'),
    exampleSeller ? SellerCard({ seller: exampleSeller }) : h('p', { class: 'ops-muted' }, 'Sample seller card appears here.')
  );

  const faq = h('div', { class: 'how-faq' },
    h('details', {}, h('summary', {}, 'Is Vouch a guarantee?'), h('p', {}, 'No. Vouch shows a record built from buyer confirmations. It is not a guarantee of future behaviour.')),
    h('details', {}, h('summary', {}, 'Who can see my data?'), h('p', {}, 'Buyers see seller records. Sellers see their own orders and reports. Staff see reports for review.')),
    h('details', {}, h('summary', {}, 'How does a seller move up a tier?'), h('p', {}, 'Tiers come from confirmed deliveries, distinct buyers, time active and dispute rate. They are never bought.')),
    h('details', {}, h('summary', {}, 'What happens in a dispute?'), h('p', {}, 'The seller has 72 hours to reply. After that, staff review and decide.'))
  );

  page.replaceChildren(
    h('header', { class: 'how-hero' },
      h('div', { class: 'how-hero__text' },
        h('h1', { class: 'page-title' }, 'How Vouch works'),
        h('p', { class: 'page-desc' }, 'A trust record built from real deliveries, not payments.'),
        h('div', { class: 'how-hero__cta' }, h('a', { class: 'btn btn--primary', href: '/lookup', 'data-link': '' }, 'Search a seller'))
      ),
      h('div', { class: 'how-hero__art', innerHTML: heroSvg })
    ),
    h('section', { class: 'how-section' },
      h('h2', { class: 'how-section__title' }, 'The journey'),
      tabs,
      stepsHost
    ),
    h('section', { class: 'how-section' },
      h('h2', { class: 'how-section__title' }, 'Trust tiers'),
      tierLadder,
      h('p', { class: 'ops-muted' }, 'Tiers come from deliveries, distinct buyers, time active and disputes. Never from a payment.')
    ),
    h('section', { class: 'how-section' },
      h('h2', { class: 'how-section__title' }, 'Example seller (sample)'),
      exampleHost
    ),
    h('section', { class: 'how-section' },
      h('h2', { class: 'how-section__title' }, 'Frequently asked questions'),
      faq
    )
  );

  return page;
}

export function renderTiersPage() {
  const page = h('div', { class: 'page ops-page' });
  const tiers = [
    ['Unverified', 'No confirmed deliveries yet.'],
    ['Verified', 'Identity and payment details checked. No delivery record yet.'],
    ['Bronze', '10+ deliveries, 8+ buyers, 30+ days active.'],
    ['Silver', '30+ deliveries, 20+ buyers, 90+ days, under 5% disputed.'],
    ['Gold', '100+ deliveries, 60+ buyers, 180+ days, under 3% disputed.'],
  ];
  page.replaceChildren(
    pageHead({ title: 'Trust tiers', description: 'Tiers come from deliveries, time and disputes, never from a payment.' }),
    h('div', { class: 'ops-wrap' },
      ...tiers.map(([name, desc]) => Card({ title: name, children: [h('p', { class: 'ops-text' }, desc)] }))
    )
  );
  return page;
}

export function renderRulesPage() {
  const page = h('div', { class: 'page ops-page' });
  page.replaceChildren(
    pageHead({ title: 'Community and report rules', description: 'Short, plain rules for posts, reports and seller replies.' }),
    h('div', { class: 'ops-wrap' },
      Card({ title: 'Posts', children: [h('p', { class: 'ops-text' }, 'Be factual. No personal attacks. Sellers can reply once.')] }),
      Card({ title: 'Reports', children: [h('p', { class: 'ops-text' }, 'One report per transaction. Provide a transaction ID and evidence. Sellers have 72 hours to reply.')] }),
      Card({ title: 'Evidence', children: [h('p', { class: 'ops-text' }, 'Images and PDFs only, 5 MB each, up to 5 files. Files are private.')] })
    )
  );
  return page;
}

export function renderThanksPage() {
  const page = h('div', { class: 'page ops-page' });
  page.replaceChildren(
    pageHead({ title: 'Thanks for joining', description: 'Waitlist thank-you page.' }),
    h('div', { class: 'ops-wrap' },
      Card({ title: 'You are on the list', children: [h('p', { class: 'ops-text' }, 'We will email you when Vouch opens in your city.')] })
    )
  );
  return page;
}