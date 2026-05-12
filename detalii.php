<?php
$conn = mysqli_connect("127.0.0.1", "root", "", "agentiebrasov");
$id = $_GET['id'];
$res = mysqli_query($conn, "SELECT d.*, f.parcare, f.animale FROM destinatii d LEFT JOIN facilitati f ON d.ID = f.destinatie_id WHERE d.ID = $id");
$d = mysqli_fetch_assoc($res);
?>
<!DOCTYPE html>
<html>
<head>
    <title>Detalii</title>
    <style>body { font-family: sans-serif; text-align: center; padding: 50px; } .box { background: white; padding: 20px; display: inline-block; border-radius: 10px; box-shadow: 0 0 10px rgba(0,0,0,0.1); }</style>
</head>
<body>
    <div class="box">
        <h1><?php echo $d['Nume']; ?></h1>
        <img src="imagini/<?php echo $d['Imagine']; ?>" style="width: 400px; border-radius: 10px;">
        <p>Preț: <?php echo $d['Pret_bilet']; ?> RON</p>
        <p>Parcare: <?php echo ($d['parcare'] ? 'DA' : 'NU'); ?> | Animale: <?php echo ($d['animale'] ? 'DA' : 'NU'); ?></p>
        <a href="rezervare.php?id=<?php echo $id; ?>" style="background: orange; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Rezervă Acum</a>
        <br><br><a href="index.php">Înapoi</a>
    </div>
</body>
</html>
