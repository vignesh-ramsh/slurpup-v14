
// A $( document ).ready() block.
$( document ).ready(function() {
});



let getTodaysDate = function(){
	let today = new Date();
	var min_date = today.toISOString().slice(0,10)
    $('#selectedDate').val(min_date);
}