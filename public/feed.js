
const button = document.querySelector('#copy-feed');
if(button){button.hidden=false;button.addEventListener('click',async()=>{const status=document.querySelector('#feed-copy-status');try{await navigator.clipboard.writeText('https://o2at.net/rss.xml');status.textContent='Feed address copied. Paste it into your RSS reader.';}catch{status.textContent='Select and copy the feed address above, then paste it into your RSS reader.';}});}
