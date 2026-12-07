export function communityImageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

export async function loadCommunityStore() {
  const [{ auth, db }, firestore] = await Promise.all([
    import('./firebase.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'),
  ]);
  const posts = firestore.collection(db, 'communityPosts');
  const snapshotRef = post => firestore.doc(post, 'content', 'snapshot');
  const likes = uid => firestore.collection(db, 'communityReactions', uid, 'likes');
  const saves = uid => firestore.collection(db, 'users', uid, 'communitySaves');

  async function user() {
    await auth.authStateReady();
    return auth.currentUser;
  }

  async function requireUser() {
    const account = await user();
    if (!account) throw Error('Sign in to use Community actions.');
    return account;
  }

  return {
    async list() {
      const query = firestore.query(posts, firestore.orderBy('postedAt', 'desc'), firestore.limit(40));
      const result = await firestore.getDocs(query);
      return result.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    },
    user,
    async activity(uid) {
      const [liked, saved] = await Promise.all([
        firestore.getDocs(likes(uid)).catch(error => {
          if (error.code !== 'permission-denied') console.error('Could not load likes.', error);
          return null;
        }),
        firestore.getDocs(saves(uid)),
      ]);
      return {
        liked: liked ? new Set(liked.docs.map(doc => doc.id)) : null,
        saved: new Set(saved.docs.map(doc => doc.id)),
      };
    },
    async savedPosts(ids) {
      const snapshots = await Promise.all([...ids].map(id => firestore.getDoc(firestore.doc(posts, id))));
      return snapshots.filter(doc => doc.exists()).map(doc => ({ ...doc.data(), id: doc.id }));
    },
    async setSaved(id, selected) {
      const account = await requireUser();
      const ref = firestore.doc(saves(account.uid), id);
      if (selected) await firestore.setDoc(ref, { savedAt: firestore.serverTimestamp() });
      else await firestore.deleteDoc(ref);
    },
    async toggleLike(id) {
      const account = await requireUser();
      const post = firestore.doc(posts, id);
      const reaction = firestore.doc(likes(account.uid), id);
      return firestore.runTransaction(db, async transaction => {
        const [summary, like] = await Promise.all([transaction.get(post), transaction.get(reaction)]);
        if (!summary.exists()) throw Error('This post is no longer available.');
        const selected = !like.exists();
        const likeCount = Math.max(0, (summary.data().likeCount ?? 0) + (selected ? 1 : -1));
        if (selected) transaction.set(reaction, { postId: id });
        else transaction.delete(reaction);
        transaction.update(post, { likeCount });
        return { selected, likeCount };
      });
    },
    async publish(book, coverSeed) {
      const account = await requireUser();
      const post = firestore.doc(posts);
      const { name } = (await account.getIdTokenResult()).claims;
      const authorName = typeof name === 'string' && name.length <= 120 ? name : '';
      const metadata = {
        ownerId: account.uid,
        title: book.title,
        coverSeed: Number.isInteger(coverSeed) ? coverSeed : null,
        thumbnail: book.images.map(image => communityImageUrl(image.thumbnail)).find(Boolean) ?? '',
        postedAt: firestore.serverTimestamp(),
      };
      const snapshot = { book: JSON.parse(JSON.stringify(book)) };
      function commit(fields) {
        const batch = firestore.writeBatch(db);
        batch.set(post, fields);
        batch.set(snapshotRef(post), snapshot);
        return batch.commit();
      }
      try {
        await commit({ ...metadata, authorName, likeCount: 0 });
      } catch (error) {
        // Preserve compatibility until the live project accepts author and like fields.
        if (error.code !== 'permission-denied') throw error;
        await commit(metadata);
      }
      return post.id;
    },
    async get(id) {
      const post = firestore.doc(posts, id);
      const [summary, snapshot] = await Promise.all([
        firestore.getDoc(post),
        firestore.getDoc(snapshotRef(post)),
      ]);
      return summary.exists() && snapshot.exists() ? { ...summary.data(), ...snapshot.data() } : null;
    },
    async remove(id) {
      const post = firestore.doc(posts, id);
      const batch = firestore.writeBatch(db);
      batch.delete(snapshotRef(post));
      batch.delete(post);
      await batch.commit();
    },
  };
}
