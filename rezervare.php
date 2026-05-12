<?php
$conn = mysqli_connect("127.0.0.1", "root", "", "agentiebrasov");
$id = $_GET['id'];
if(isset($_POST['ok'])) {
    $n = $_POST['n']; $e = $_POST['e']; $d = $_POST['d'];
    mysqli_query($conn, "INSERT INTO programare (nume_vizitator, email_vizitator, destinatie_id, data_planificata) VALUES ('$n', '$e', $id, '$d')");
    echo "<script>alert('Succes!'); window.location.href='index.php';</script>";
}
?>
<form method="POST" style="font-family: sans-serif; width: 300px; margin: 100px auto; border: 1px solid #ccc; padding: 20px;">
    <h2>Rezervare</h2>
    <input type="text" name="n" placeholder="Nume" required style="width: 100%; margin-bottom: 10px;">
    <input type="email" name="e" placeholder="Email" required style="width: 100%; margin-bottom: 10px;">
    <input type="date" name="d" required style="width: 100%; margin-bottom: 10px;">
    <button type="submit" name="ok" style="width: 100%;">Trimite</button>
</form>
