export function communityImageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

export function communityCoverUrl(value) {
  if (typeof value === 'string' && value.length <= 2048 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
  return communityImageUrl(value);
}

function encodeCoverThumbnail(ratio, paint) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return '';
  // The existing Firestore thumbnail field allows up to 2,048 characters.
  for (const width of [160, 120, 90, 64, 48, 32]) {
    canvas.width = width;
    canvas.height = Math.round(width * ratio);
    paint(context, canvas.width, canvas.height);
    const thumbnail = canvas.toDataURL('image/jpeg', 0.55);
    if (communityCoverUrl(thumbnail)) return thumbnail;
  }
  return '';
}

function drawnCoverThumbnail(drawing) {
  if (!drawing?.length) return '';
  return encodeCoverThumbnail(838 / 544, (context, width, height) => {
    context.scale(width / 544, height / 838);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 544, 838);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const { points, width: strokeWidth } of drawing) {
      context.lineWidth = strokeWidth;
      context.beginPath();
      context.moveTo(points[0], points[1]);
      if (points.length === 2) context.lineTo(points[0] + 0.01, points[1]);
      for (let index = 2; index < points.length; index += 2) {
        context.lineTo(points[index], points[index + 1]);
      }
      context.stroke();
    }
  });
}

export const snapshotCoverMarker = 'snapshot-cover';

function uploadedCoverUrl(value) {
  return typeof value === 'string' && value.length <= 670_000 &&
    /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : '';
}

export async function loadCommunityStore() {
  const [{ auth, db }, firestore] = await Promise.all([
    import('./firebase.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js'),
  ]);
  const posts = firestore.collection(db, 'communityPosts');
  const snapshotRef = post => firestore.doc(post, 'content', 'snapshot');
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
    async listMine() {
      const account = await requireUser();
      const ownPosts = firestore.where('ownerId', '==', account.uid);
      const results = [];
      const pageSize = 40;
      let after;
      while (true) {
        const constraints = [ownPosts, firestore.limit(pageSize)];
        if (after) constraints.push(firestore.startAfter(after));
        const page = await firestore.getDocs(firestore.query(posts, ...constraints));
        results.push(...page.docs.map(doc => ({ ...doc.data(), id: doc.id })));
        if (page.docs.length < pageSize) break;
        after = page.docs.at(-1);
      }
      return results.sort((a, b) => (b.postedAt?.toMillis?.() ?? 0) - (a.postedAt?.toMillis?.() ?? 0));
    },
    async savedIds(uid) {
      const saved = await firestore.getDocs(saves(uid));
      return new Set(saved.docs.map(doc => doc.id));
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
    async publish(book, { coverImage, coverDrawing }) {
      const account = await requireUser();
      const post = firestore.doc(posts);
      const { name } = (await account.getIdTokenResult()).claims;
      const authorName = typeof name === 'string' && name.length <= 120 ? name : '';
      const savedCover = uploadedCoverUrl(coverImage);
      const uploadedImageCover = book.images[0]?.uploaded && uploadedCoverUrl(book.images[0].thumbnail);
      const drawing = savedCover ? '' : drawnCoverThumbnail(coverDrawing);
      const thumbnail = savedCover ? snapshotCoverMarker : drawing ||
        (uploadedImageCover ? snapshotCoverMarker :
          (book.images.map(image => communityImageUrl(image.thumbnail)).find(Boolean) ?? ''));
      const metadata = {
        ownerId: account.uid,
        title: book.title,
        thumbnail,
        postedAt: firestore.serverTimestamp(),
      };
      // Keep full-quality cover data in the snapshot so feed metadata stays small.
      const images = savedCover
        ? [{ isCover: true, thumbnail: savedCover }, ...book.images]
        : book.images;
      const snapshot = { book: JSON.parse(JSON.stringify({ ...book, images })) };
      function commit(fields) {
        const batch = firestore.writeBatch(db);
        batch.set(post, fields);
        batch.set(snapshotRef(post), snapshot);
        return batch.commit();
      }
      try {
        await commit({ ...metadata, authorName });
      } catch (error) {
        // Preserve compatibility with projects that do not accept the author field.
        if (error.code !== 'permission-denied') throw error;
        await commit(metadata);
      }
      return post.id;
    },
    async coverThumbnail(id) {
      const snapshot = await firestore.getDoc(snapshotRef(firestore.doc(posts, id)));
      const first = snapshot.data()?.book?.images?.[0];
      return first?.isCover || first?.uploaded ? uploadedCoverUrl(first.thumbnail) : '';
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
