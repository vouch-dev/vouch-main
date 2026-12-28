import { h } from '../components/ui/dom.js';
import { Card } from '../components/ui/Card.js';
import { Button } from '../components/ui/Button.js';
import { Skeleton } from '../components/ui/Skeleton.js';
import { EmptyState } from '../components/ui/EmptyState.js';
import { PostCard } from '../components/domain/PostCard.js';
import { searchSellers, listPosts } from '../lib/api.js';
import { useSession } from '../lib/auth.js';
import { go } from './pagekit.js';

export function renderHomePage() {
  const session = useSession();
  const page = h('div', { class: 'page home-page' });

  const input = h('input', {
    class: 'input home-search__input',
    id: 'home-search',
    type: 'search',
    placeholder: 'Search a seller handle',
    'aria-label': 'Seller handle',
  });

  const results = h('div', { class: 'home-search__results', 'aria-live': 'polite' });

  async function runSearch() {
    const q = input.value.trim();
    if (!q) {
      results.replaceChildren();
      return;
    }
    results.replaceChildren(h('div', { class: 'card' }, Skeleton({ lines: 2 })));
    try {
      const sellers = await searchSellers(q);
      if (!sellers.length) {
        results.replaceChildren(EmptyState({ title: 'No record yet', description: 'Try another handle or check the spelling.', actionLabel: 'Clear', onAction: () => { input.value = ''; results.replaceChildren(); } }));
        return;
      }
      results.replaceChildren(
        h('div', { class: 'home-search__list' },
          ...sellers.slice(0, 6).map((s) =>
            h('a', { class: 'home-search__item', href: `/seller/${encodeURIComponent(s.handle)}`, 'data-link': '' },
              h('span', { class: 'home-search__handle' }, `@${s.handle}`),
              h('span', { class: 'home-search__meta' }, `${s.category} · ${s.tier}`)
            )
          )
        )
      );
    } catch {
      results.replaceChildren(EmptyState({ title: 'Could not search', description: 'Try again.', actionLabel: 'Retry', onAction: runSearch }));
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(input._t);
    input._t = setTimeout(runSearch, 250);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); runSearch(); }
  });

  const buyerCards = h('div', { class: 'home-quick' },
    Card({ title: 'Check a seller', description: 'Search before you pay.', children: [Button({ label: 'Open lookup', onClick: () => go('/lookup') })] }),
    Card({ title: 'Confirm a delivery', description: 'Confirm only after the parcel arrives.', children: [Button({ label: 'My confirmations', onClick: () => go('/account/confirmations'), variant: 'secondary' })] })
  );
  const sellerCards = h('div', { class: 'home-quick' },
    Card({ title: 'Add an order', description: 'Create a confirmation link for a buyer.', children: [Button({ label: 'Orders', onClick: () => go('/dashboard/orders') })] }),
    Card({ title: 'View your record', description: 'See your public profile.', children: [Button({ label: 'Dashboard', onClick: () => go('/dashboard'), variant: 'secondary' })] })
  );

  const postsHost = h('div', { class: 'home-posts' });

  async function loadPosts() {
    postsHost.replaceChildren(h('div', { class: 'card' }, Skeleton({ lines: 3 })));
    try {
      const posts = await listPosts();
      if (!posts.length) {
        postsHost.replaceChildren(EmptyState({ title: 'No posts yet', description: 'Community posts appear here.' }));
        return;
      }
      postsHost.replaceChildren(...posts.slice(0, 5).map((p) => PostCard({ post: p, compact: true })));
    } catch {
      postsHost.replaceChildren(EmptyState({ title: 'Could not load posts', description: 'Try again.', actionLabel: 'Retry', onAction: loadPosts }));
    }
  }
  loadPosts();

  const role = session.role;
  const quickSection = role === 'seller'
    ? h('section', { class: 'home-section' }, h('h2', { class: 'home-section__title' }, 'Seller actions'), sellerCards)
    : h('section', { class: 'home-section' }, h('h2', { class: 'home-section__title' }, 'Buyer actions'), buyerCards);

  page.append(
    h('header', { class: 'page-head' }, h('h1', { class: 'page-title' }, 'Home'), h('p', { class: 'page-desc' }, 'Search a seller, take an action, or read the latest community posts.')),
    h('section', { class: 'home-search card' },
      h('h2', { class: 'home-section__title' }, 'Find a seller'),
      h('div', { class: 'home-search__box' }, input),
      results
    ),
    quickSection,
    h('section', { class: 'home-section' }, h('h2', { class: 'home-section__title' }, 'Recent community posts'), postsHost)
  );

  return page;
}
