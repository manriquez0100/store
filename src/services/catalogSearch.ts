import type { Book } from '../types';

export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es-MX').replace(/[^a-z0-9]+/g, ' ').trim();
}

const join = (parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');
export const bookSearchText = (book: Book) => join([
  book.title, book.author, book.category, book.publisher, book.isbn, ...(book.searchTerms ?? []),
]);

const significant = (term: string) => !['el','la','los','las','de','del','en','un','una','y','a','al','por','the','of','and'].includes(term);
const withoutLeadingArticle = (value: string) => value.replace(/^(?:el|la|los|las|un|una|the|a|an) /, '');
function oneEditAway(a:string,b:string){
  if(a===b)return true;
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0,j=0,edits=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;continue;}
    if(++edits>1)return false;
    if(a.length>=b.length)i++;
    if(b.length>=a.length)j++;
  }
  return edits+(i<a.length||j<b.length?1:0)<=1;
}

export function catalogMatcher(query: string) {
  const phrase = normalizeSearch(query);
  const terms = [...new Set(phrase.split(' ').filter(Boolean))];
  const main = terms.filter(significant);
  const required = main.length ? main : terms;
  return (entry: {title:string;text?:string;author?:string;isbn?:string}): number => {
    if (!required.length) return query.trim() ? 0 : 1;
    const title = normalizeSearch(entry.title);
    if (title === phrase) return 600;
    const isbn = entry.isbn?.replace(/[^0-9x]/gi, '').toLowerCase();
    const compact = phrase.replace(/ /g, '');
    if (isbn && /^[0-9]{9}(?:[0-9x]|[0-9]{4})$/.test(compact) && isbn === compact) return 590;
    if (withoutLeadingArticle(title) === withoutLeadingArticle(phrase)) return 580;
    const titleWords = title.split(' ');
    const paddedTitle = ' ' + title + ' ';
    if (paddedTitle.includes(' ' + phrase + ' ')) {
      const extraWords = Math.max(0, titleWords.length - terms.length);
      const startsWithPhrase = withoutLeadingArticle(title).startsWith(withoutLeadingArticle(phrase) + ' ');
      return (startsWithPhrase ? 550 : 530) - Math.min(extraWords * 2, 18);
    }
    const coverage = required.filter(word => titleWords.includes(word)).length;
    if (coverage === required.length) return 450;
    const author = normalizeSearch(entry.author ?? '');
    if (author === phrase) return 410;
    if ((' ' + author + ' ').includes(' ' + phrase + ' ')) return 400;
    const text = normalizeSearch(join([entry.title,entry.text,entry.author,entry.isbn]));
    const words = text.split(' ');
    if (required.every(word => words.includes(word))) {
      return 300 + Math.floor(coverage / required.length * 60) + Number((' '+text+' ').includes(' '+phrase+' ')) * 12;
    }
    // Keep incomplete typing useful, but never match an isolated digit inside
    // another volume number or letters in the middle of an unrelated word.
    const partial=required.every(word => words.includes(word) ||
      (/^[a-z]{3,}$/.test(word) && words.some(candidate => candidate.startsWith(word))))
      ? 100 + Math.floor(coverage / required.length * 50) : 0;
    if(partial)return partial;
    // A single typo in a sufficiently long word can still find a book, but
    // it always ranks below exact and prefix matches.
    const near=(candidates:string[])=>required.every(word=>candidates.includes(word)||
      (word.length>=5&&candidates.some(candidate=>candidate.length>=4&&oneEditAway(word,candidate))));
    if(near(titleWords))return 90-Math.min(Math.max(0,titleWords.length-required.length)*2,20);
    return near(words)?60:0;
  };
}

export function matchesBook(book: Book, query: string): boolean {
  return catalogMatcher(query)({...book,text:bookSearchText(book)}) > 0;
}
